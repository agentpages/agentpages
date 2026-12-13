import { type ThingOp, unknownFault, faultMessage } from "@agentpages/things";
import type { Theme } from "../theme/theme.js";
import { inField, refusedFor } from "./refused.js";
import type { Bench } from "./targets.js";

type Properties = Record<string, unknown>;

const isProperties = (value: unknown): value is Properties => typeof value === "object" && value !== null && !Array.isArray(value);

/** What is there by name. Anything else is refused with what it takes. */
const namedValues = (value: unknown, example: object): [string, unknown][] => {
  if (isProperties(value)) return Object.entries(value);
  throw refusedFor("attribute_value", `It is ${JSON.stringify(value)}, and takes values by their names, such as ${JSON.stringify(example)}.`);
};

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

const opsFor = (bench: Bench, [group, value]: [string, unknown]): ThingOp[] => {
  if (group === "colors") return tokenOps("color", { value, example: "#1a7fc2" });
  if (group === "fonts") return tokenOps("font", { value, example: "Georgia, serif" });
  if (group === "kinds") return kindOps(bench.draft.now.deck.theme, value);
  if (group === "styles") return styleOps(bench, value);
  throw refusedFor("attribute_unknown", faultMessage(unknownFault({ code: "attribute_unknown", names: ["colors", "fonts", "kinds", "styles"] }, [group, value])));
};

/** Changes the colours, the fonts and the looks that the slides share. What is null goes. */
export const setTheme = (bench: Bench, attrs: Properties): void => {
  for (const [group, value] of Object.entries(attrs)) inField(group, () => { bench.draft.share(opsFor(bench, [group, value])); });
};

const asTokens = (key: "color" | "font", values: Record<string, string>): [string, object][] => Object.entries(values).map(([name, value]) => [name, { [key]: value }]);

/** The ops that add to the theme what HTML brings. */
export const addingOps = ({ colors, fonts, kinds, styles }: Theme): ThingOp[] => {
  const tokens = [...asTokens("color", colors), ...asTokens("font", fonts)];
  const looks = Object.entries(kinds).flatMap(([kind, look]) => Object.entries(look).map(([name, value]): [string, unknown] => [`${kind}/${name}`, value]));
  return [
    ...(tokens.length === 0 ? [] : [{ op: "set", root: "tokens", set: Object.fromEntries(tokens) } as const]),
    ...(looks.length === 0 ? [] : [{ op: "set", root: "kinds", set: Object.fromEntries(looks) } as const]),
    ...(styles.length === 0 ? [] : [{ op: "insert", root: "styles", at: { side: "end" }, things: styles.map(({ id, name, style }) => ({ id, kind: "style", set: Object.assign({ name }, style) })) } as const]),
  ];
};
