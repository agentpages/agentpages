import type { Mark, Node } from "prosemirror-model";
import { atomOf } from "../model/places.js";
import { type ChipName, CHIPS, DAY_PATTERN, schema } from "../model/schema.js";
import { TOKEN } from "../model/text.js";

/** A chip as Markdown has it: `:date[2026-09-29]`, `:mention[me]`, `:pick[Done]{enum=status}`, `:tab[Budget]{id=t2}`. */
export const CHIP_PATTERN: RegExp = /(:(?:date|mention|pick|tab)\[[^\]\n]*\](?:\{[^}\n]*\})?)/u;

const PARTS = /^:(?<name>\w+)\[(?<label>[^\]]*)\](?:\{(?<attributes>[^}]*)\})?$/u;

const ATTRIBUTE = /(?<key>[\w-]+)(?:=(?:"(?<quoted>[^"]*)"|(?<bare>\S+)))?/gu;

/** What a chip says, before the names in it are settled. */
interface Written {
  name: ChipName;
  label: string;
  attributes: Map<string, string>;
}

const isChip = (name: string): name is ChipName => CHIPS.some((chip) => chip === name);

const writtenIn = (markdown: string): Written | undefined => {
  const { name = "", label = "", attributes = "" } = PARTS.exec(markdown)?.groups ?? {};
  const pairs = [...attributes.matchAll(ATTRIBUTE)].map(({ groups = {} }): [string, string] => [groups.key ?? "", groups.quoted ?? groups.bare ?? ""]);
  return isChip(name) ? { name, label: label.trim(), attributes: new Map(pairs) } : undefined;
};

const isDay = (day: string): boolean => DAY_PATTERN.test(day) && new Date(`${day}T00:00:00Z`).toISOString().startsWith(day);

type Marking = (written: Omit<Written, "name">) => Mark | string;

const dateOf: Marking = ({ label }) => (isDay(label) ? schema.mark("date", { day: label }) : "A date is a day that exists, as in :date[2026-09-29]");

const mentionOf: Marking = ({ label, attributes }) => {
  const id = attributes.get("id") ?? (label === "me" ? "me" : undefined);
  return id === undefined ? "A mention is :mention[me] or :mention[]{id=…} with an id read before" : schema.mark("mention", { id });
};

const pickOf: Marking = ({ label, attributes }) => {
  const list = attributes.get("enum");
  return list === undefined ? "A dropdown names its list, as in :pick[Done]{enum=status}" : schema.mark("pick", { enum: list, option: label });
};

const tabOf: Marking = ({ label, attributes }) => {
  const tab = attributes.get("id") ?? label;
  return tab === "" ? "A link to a tab is :tab[Name] or :tab[]{id=…}" : schema.mark("tab", { tab });
};

/** The mark of a chip as it is written, with the names that an edit settles, or why it is no chip. */
const MARKING: Record<ChipName, Marking> = { date: dateOf, mention: mentionOf, pick: pickOf, tab: tabOf };

/** The mark of a chip written in Markdown, or why it stays text. */
export const chipFrom = (markdown: string): Mark | string => {
  const written = writtenIn(markdown);
  return written === undefined ? "Not a chip" : MARKING[written.name](written);
};

const { open: OPEN, separator: SEPARATOR, close: CLOSE } = TOKEN;

/** A chip in text, which `named` turns into its Markdown once the names it points to are known. */
export const chipToken = ({ type, attrs }: Mark): string => {
  if (type === schema.marks.date) return `:date[${String(attrs.day)}]`;
  const parts = type === schema.marks.pick ? [attrs.enum, attrs.option] : [attrs.id ?? attrs.tab];
  return OPEN + [type.name, ...parts.map(String)].join(SEPARATOR) + CLOSE;
};

/** Every chip in a text. */
export const TOKENS: RegExp = new RegExp(`${OPEN}([^${CLOSE}]*)${CLOSE}`, "gu");

export const tokenParts = (token: string): string[] => token.split(SEPARATOR);

/** The text of a block, with a token for each chip in it. */
export const textWithChips = (node: Node): string =>
  node.children.map((child) => {
    const atom = atomOf(child);
    return atom === undefined || atom.type === schema.marks.footnote ? child.textContent : Array.from(child.textContent, () => chipToken(atom)).join("");
  }).join("");
