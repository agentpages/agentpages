import type { ThingOp } from "@agentpages/things";
import type { Theme } from "../theme/theme.js";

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
