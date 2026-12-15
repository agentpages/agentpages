import type { Node } from "prosemirror-model";
import { isChip } from "../model/chips.js";
import { DAY_PATTERN, schema } from "../model/schema.js";
import { TOKEN } from "../model/text.js";

/** A chip as Markdown has it: `:date[2026-09-29]`, `:mention[me]`, `:pick[Done]{enum=status}`, `:tab[Budget]{id=t2}`. */
export const CHIP_PATTERN: RegExp = /(:(?:date|mention|pick|tab)\[[^\]\n]*\](?:\{[^}\n]*\})?)/u;

const ATTRIBUTE = /([\w-]+)(?:=(?:"([^"]*)"|(\S+)))?/gu;

interface Written {
  label: string;
  attributes: Map<string, string>;
}

const isDay = (day: string): boolean => DAY_PATTERN.test(day) && new Date(`${day}T00:00:00Z`).toISOString().startsWith(day);

type Making = (written: Written) => Node | string;

const dateOf: Making = ({ label }) => (isDay(label) ? schema.nodes.date.create({ day: label }) : "A date is a day that exists, as in :date[2026-09-29]");

const mentionOf: Making = ({ label, attributes }) => {
  const id = attributes.get("id") ?? (label === "me" ? "me" : undefined);
  return id === undefined ? "A mention is :mention[me] or :mention[]{id=…} with an id read before" : schema.nodes.mention.create({ id });
};

const pickOf: Making = ({ label, attributes }) => {
  const list = attributes.get("enum");
  return list === undefined ? "A dropdown names its list, as in :pick[Done]{enum=status}" : schema.nodes.pick.create({ enum: list, option: label });
};

const tabOf: Making = ({ label, attributes }) => {
  const tab = attributes.get("id") ?? label;
  return tab === "" ? "A link to a tab is :tab[Name] or :tab[]{id=…}" : schema.nodes.tab.create({ tab });
};

export const chipFrom = (markdown: string): Node | string => {
  const open = markdown.indexOf("[");
  const close = markdown.indexOf("]", open);
  const name = markdown.slice(1, open);
  const label = markdown.slice(open + 1, close).trim();
  const pairs = [...markdown.slice(close + 2, -1).matchAll(ATTRIBUTE)].map(([, key, quoted, bare]): [string, string] => [String(key), quoted ?? bare ?? ""]);
  const written = { label, attributes: new Map(pairs) };
  if (name === "date") return dateOf(written);
  if (name === "mention") return mentionOf(written);
  if (name === "pick") return pickOf(written);
  return tabOf(written);
};

const { open: OPEN, separator: SEPARATOR, close: CLOSE } = TOKEN;

/** A chip in text, which `named` turns into its Markdown once the names it points to are known. */
export const chipToken = ({ type, attrs }: Node): string => {
  if (type === schema.nodes.date) return `:date[${String(attrs.day)}]`;
  const parts = type === schema.nodes.pick ? [attrs.enum, attrs.option] : [attrs.id ?? attrs.tab];
  return OPEN + [type.name, ...parts.map(String)].join(SEPARATOR) + CLOSE;
};

/** Every chip in a text. */
export const TOKENS: RegExp = new RegExp(`${OPEN}([^${CLOSE}]*)${CLOSE}`, "gu");

export const tokenParts = (token: string): string[] => token.split(SEPARATOR);

/** The text of a block, with a token for each chip in it. */
export const textWithChips = (node: Node): string =>
  node.children.map((child) => (isChip(child) ? chipToken(child) : child.textContent)).join("");
