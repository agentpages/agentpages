import { type Entries, inRoot } from "../entries/entries.js";
import { attributeFault, type PropertyFault, type PropertyWrite, styleFault, unknownFault } from "../properties/check.js";
import { styledFault, styleIn } from "../properties/look.js";
import { type KindRule, type DocumentLayout, thingsIn } from "../things/things.js";
import { type Tree, treeOf } from "../things/tree.js";
import { STYLE_CLASS, type Theme, THEMED_KINDS, type ThemeStyle, TOKEN, TOKEN_NAME } from "./theme.js";

/** The roots of a theme. */
export const THEME_ROOTS = ["tokens", "kinds", "styles"] as const;

const [TOKENS, KINDS, STYLES] = THEME_ROOTS;

/** What is wrong with a colour or a font and its name, if anything. */
const tokenFault = (write: PropertyWrite): PropertyFault | undefined => {
  const [name] = write;
  const names = TOKEN_NAME.allows(name) ? [name] : [`names of ${TOKEN_NAME.allowed}`];
  return attributeFault({ names, rules: { [name]: TOKEN } }, write);
};

/** What is wrong with a property of the look of a kind, named as `h1/font-size`, if anything. */
const kindFault = ([key, value]: PropertyWrite): PropertyFault | undefined => {
  const kind = THEMED_KINDS.find((one) => key.startsWith(`${one}/`));
  if (kind === undefined) return unknownFault({ code: "attribute_unknown", names: THEMED_KINDS.map((one) => `${one}/font-size`) }, [key, value]);
  return styleFault(key.slice(kind.length + 1), value);
};

const STYLE_RULE: KindRule = { holds: new Set(), fault: (write) => styledFault({ names: ["name"], rules: { name: STYLE_CLASS } }, write) };

const STYLE_KINDS = new Map([["style", STYLE_RULE]]);

/** What a theme is in a document, with at most so many styles. */
export const themeLayout = (maxStyles: number): DocumentLayout => ({
  values: new Map([
    [TOKENS, tokenFault],
    [KINDS, kindFault],
  ]),
  things: new Map([[STYLES, { kinds: STYLE_KINDS, most: maxStyles }]]),
});

/** The first of `name`, `name-2`, `name-3` and so on that is free. */
const freeName = (taken: ReadonlySet<string>, name: string): string => {
  let [free, count] = [name, 1];
  while (taken.has(free)) {
    count += 1;
    free = `${name}-${String(count)}`;
  }
  return free;
};

/** The styles in order, each with a name of its own: the first that has a name keeps it. */
const stylesIn = (tree: Tree): ThemeStyle[] => {
  const written = tree.childrenOf(null).map(({ thing: { id, properties } }) => {
    const name = properties.get("name");
    return { id, name: STYLE_CLASS.allows(name) ? name : "style", style: styleIn(properties) };
  });
  const [taken, kept] = [new Set(written.map(({ name }) => name)), new Set<string>()];
  return written.map(({ id, name, style }) => {
    const free = kept.has(name) ? freeName(taken, name) : name;
    kept.add(name);
    taken.add(free);
    return { id, name: free, style };
  });
};

const kindLook = (held: ReadonlyMap<string, unknown>, kind: string): Map<string, unknown> =>
  new Map([...held].filter(([key]) => key.startsWith(`${kind}/`)).map(([key, value]) => [key.slice(kind.length + 1), value]));

const tokensIn = (held: ReadonlyMap<string, unknown>): Pick<Theme, "colors" | "fonts"> => {
  const tokens = [...held].flatMap(([name, value]) => (TOKEN.allows(value) ? [{ name, ...value }] : []));
  return {
    colors: Object.fromEntries(tokens.flatMap((token) => ("color" in token ? [[token.name, token.color]] : []))),
    fonts: Object.fromEntries(tokens.flatMap((token) => ("font" in token ? [[token.name, token.font]] : []))),
  };
};

const kindsIn = (held: ReadonlyMap<string, unknown>): Theme["kinds"] => {
  const kinds: Theme["kinds"] = {};
  for (const kind of THEMED_KINDS) {
    const look = kindLook(held, kind);
    if (look.size > 0) kinds[kind] = styleIn(look);
  }
  return kinds;
};

/** The theme that a document holds. `tree` is of its styles. */
export const readTheme = (entries: Entries, tree: Tree): Theme => ({ ...tokensIn(inRoot(entries, TOKENS)), kinds: kindsIn(inRoot(entries, KINDS)), styles: stylesIn(tree) });

/** What is where among the styles. */
export const stylesTree = (entries: Entries): Tree => treeOf({ things: thingsIn(inRoot(entries, STYLES)), kinds: STYLE_KINDS });
