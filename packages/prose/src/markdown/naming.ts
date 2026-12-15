import type { DocNames } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { ProseRefusal } from "../model/refusal.js";
import { chipToken, TOKENS, tokenParts } from "./chips.js";

/** A name between the brackets of a chip, which it cannot end. */
const label = (name: string): string => name.replaceAll(/[\]\n]/gu, " ");

const mentionOf = ([id = ""]: string[], { me, people }: DocNames): string => {
  if (id === me) return ":mention[me]";
  const name = people.find((person) => person.id === id)?.name;
  return name === undefined ? `:mention[]{id=${id} gone}` : `:mention[${label(name)}]{id=${id}}`;
};

const pickOf = ([list = "", option = ""]: string[], { enums }: DocNames): string => {
  const choices = enums.find(({ id }) => id === list)?.options;
  const name = option === "" ? "" : choices?.find(({ id }) => id === option)?.name;
  return name === undefined ? `:pick[]{enum=${list} gone}` : `:pick[${label(name)}]{enum=${list}}`;
};

const tabOf = ([id = ""]: string[], { tabs }: DocNames): string => {
  const name = tabs.find((tab) => tab.id === id)?.name;
  return name === undefined ? `:tab[]{id=${id} gone}` : `:tab[${label(name)}]{id=${id}}`;
};

const NAMERS: Record<string, (parts: string[], names: DocNames) => string> = { mention: mentionOf, pick: pickOf, tab: tabOf };

/** A text with each chip in it written as Markdown, under the names it points to now. A chip whose name is gone says so. */
export const named = (text: string, names: DocNames): string =>
  text.replaceAll(TOKENS, (...[, token]: string[]) => {
    const [kind = "", ...parts] = tokenParts(token ?? "");
    return NAMERS[kind]?.(parts, names) ?? "";
  });

/** A refusal with the chips in it under the names they point to now. */
export const refusalNamed = (refusal: ProseRefusal, names: DocNames): ProseRefusal => {
  const { message, current } = refusal;
  return { ...refusal, message: named(message, names), ...(current === undefined ? {} : { current: named(current, names) }) };
};

const LABEL = /\[(?<label>[^\]]*)\]/u;

/** What a chip shows under the names it points to now: a day, a name, or nothing once its name is gone. */
export const labelOf = (chip: Node, names: DocNames): string => LABEL.exec(named(chipToken(chip), names))?.groups?.label ?? "";
