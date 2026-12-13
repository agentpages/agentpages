import { type ThingOp, unknownFault, faultMessage } from "@agentpages/things";
import type { Theme } from "../theme/theme.js";
import { layoutOps } from "./layouts.js";
import { inField, refusedFor } from "./refused.js";
import { namedValues, type Properties } from "./properties.js";
import type { Bench } from "./targets.js";

/** The properties of one look. Null stands for each that it has, to remove it. */
const lookIn = ([name, value]: [string, unknown], had: object): Properties => {
  if (value === null) return Object.fromEntries(Object.keys(had).map((property) => [property, null]));
  return Object.fromEntries(inField(name, () => namedValues(value, { "font-size": "96px" })));
};

const tokenOps = (key: "color" | "font", { value, example }: { value: unknown; example: string }): ThingOp[] => {
  const set = namedValues(value, { accent: example }).map(([name, one]): [string, object | null] => [name, one === null ? null : { [key]: one }]);
  return [{ op: "set", root: "tokens", set: Object.fromEntries(set) }];
};

const kindOps = (theme: Theme, value: unknown): ThingOp[] => {
  const looks = new Map<string, object>(Object.entries(theme.kinds));
  const set = namedValues(value, { h1: { "font-size": "96px" } }).flatMap((named) => {
    const [kind] = named;
    return Object.entries(lookIn(named, looks.get(kind) ?? {})).map(([name, one]): [string, unknown] => [`${kind}/${name}`, one]);
  });
  return [{ op: "set", root: "kinds", set: Object.fromEntries(set) }];
};

const styleOps = ({ draft }: Bench, value: unknown): ThingOp[] => {
  const { styles } = draft.now.deck.theme;
  return namedValues(value, { caption: { color: "var(--soft)" } }).map((named): ThingOp => {
    const [name, look] = named;
    const found = styles.find((one) => one.name === name);
    if (found !== undefined) return look === null ? { op: "delete", root: "styles", ids: [found.id], force: true } : { op: "set", root: "styles", id: found.id, set: lookIn(named, {}) };
    if (look === null) throw refusedFor("style_unknown", `The theme has no style ${JSON.stringify(name)} to remove. There are: ${styles.map((one) => one.name).join(", ")}.`);
    draft.notices.add(`The theme has a new style, ${name}.`);
    return { op: "insert", root: "styles", at: { side: "end" }, things: [{ id: draft.newId(), kind: "style", set: { name, ...lookIn(named, {}) } }] };
  });
};

/** What a theme has, in the order it is set: a layout names styles, and those name colours and fonts. */
const GROUPS = ["colors", "fonts", "kinds", "styles", "layouts"];

const opsFor = (bench: Bench, [group, value]: [string, unknown]): ThingOp[] => {
  if (group === "colors") return tokenOps("color", { value, example: "#1a7fc2" });
  if (group === "fonts") return tokenOps("font", { value, example: "Georgia, serif" });
  if (group === "kinds") return kindOps(bench.draft.now.deck.theme, value);
  if (group === "styles") return styleOps(bench, value);
  if (group === "layouts") return layoutOps(bench, value);
  throw refusedFor("attribute_unknown", faultMessage(unknownFault({ code: "attribute_unknown", names: GROUPS }, [group, value])));
};

/** Changes the colours, the fonts and the looks that the slides share. What is null goes. */
export const setTheme = (bench: Bench, attrs: Properties): void => {
  const inOrder = Object.entries(attrs).toSorted(([one], [other]) => GROUPS.indexOf(one) - GROUPS.indexOf(other));
  for (const [group, value] of inOrder) inField(group, () => { bench.draft.share(opsFor(bench, [group, value])); });
};
