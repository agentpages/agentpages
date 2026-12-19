import type { DocNames } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { ProseRefusal } from "../model/refusal.js";
import { chipToken, TOKENS, tokenParts } from "./chips.js";

/** The names that chips point to, and the person that `:mention[me]` is, if they write as someone. */
type ChipNames = Omit<DocNames, "me"> & Partial<Pick<DocNames, "me">>;

/** A name between the brackets of a chip, which it cannot end. */
const label = (name: string): string => name.replaceAll(/[\]\n]/gu, " ");

const mentionOf = (parts: string[], { me, people }: ChipNames): string => {
  const id = String(parts[0]);
  if (id === me) return ":mention[me]";
  const name = people.find((person) => person.id === id)?.name;
  return name === undefined ? `:mention[]{id=${id} gone}` : `:mention[${label(name)}]{id=${id}}`;
};

const pickOf = (parts: string[], { enums }: ChipNames): string => {
  const [list, option] = [String(parts[0]), String(parts[1])];
  const choices = enums.find(({ id }) => id === list)?.options;
  const name = option === "" ? "" : choices?.find(({ id }) => id === option)?.name;
  return name === undefined ? `:pick[]{enum=${list} gone}` : `:pick[${label(name)}]{enum=${list}}`;
};

const tabOf = (parts: string[], { tabs }: ChipNames): string => {
  const id = String(parts[0]);
  const name = tabs.find((tab) => tab.id === id)?.name;
  return name === undefined ? `:tab[]{id=${id} gone}` : `:tab[${label(name)}]{id=${id}}`;
};

const namedToken = (token: string, names: ChipNames): string => {
  const [kind, ...parts] = tokenParts(token);
  if (kind === "mention") return mentionOf(parts, names);
  if (kind === "pick") return pickOf(parts, names);
  return tabOf(parts, names);
};

/** A text with each chip in it written as Markdown, under the names it points to now. A chip whose name is gone says so. */
export const named = (text: string, names: ChipNames): string =>
  text.replaceAll(TOKENS, (_, token: string) => namedToken(token, names));

/** A refusal with the chips in it under the names they point to now. */
export const refusalNamed = (refusal: ProseRefusal, names: DocNames): ProseRefusal => {
  const { message, current } = refusal;
  return { ...refusal, message: named(message, names), ...(current === undefined ? {} : { current: named(current, names) }) };
};

/** What a chip shows under the names it points to now: a day, a name, or nothing once its name is gone. */
export const labelOf = (chip: Node, names: ChipNames): string => {
  const shown = named(chipToken(chip), names);
  return shown.slice(shown.indexOf("[") + 1, shown.indexOf("]"));
};
