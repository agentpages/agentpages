import type { Node } from "prosemirror-model";
import type { Names } from "../../shelf/shelf.js";

/** How a chip shows: its words, and whether what it names is gone. */
interface Label {
  words: string;
  color?: string;
  isBroken: boolean;
}

const dayOf = (day: string): string => new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const personOf = (id: string, { people, viewer }: Names): Label => {
  const name = people.find((person) => person.id === id)?.name ?? (viewer?.id === id ? viewer.name : undefined);
  return name === undefined ? { words: "@someone", isBroken: true } : { words: `@${name}`, isBroken: false };
};

const choiceOf = ({ enum: list, option }: Node["attrs"], { enums }: Names): Label => {
  const choice = enums.find(({ id }) => id === list)?.options.find(({ id }) => id === option);
  if (option === "") return { words: "Choose…", isBroken: false };
  return choice === undefined ? { words: "Removed choice", isBroken: true } : { words: choice.name, ...(choice.color === undefined ? {} : { color: choice.color }), isBroken: false };
};

const tabOf = (id: string, { tabs }: Names): Label => {
  const name = tabs.find((tab) => tab.id === id)?.name;
  return name === undefined ? { words: "Deleted tab", isBroken: true } : { words: name, isBroken: false };
};

const labelOf = ({ type, attrs }: Node, names: Names): Label => {
  if (type.name === "date") return { words: dayOf(String(attrs.day)), isBroken: false };
  if (type.name === "mention") return personOf(String(attrs.id), names);
  return type.name === "pick" ? choiceOf(attrs, names) : tabOf(String(attrs.tab), names);
};

/** The attributes of the element of a chip, under the names there are now. */
export const shownAs = (chip: Node, names: Names): Record<string, string> => {
  const { words, color, isBroken } = labelOf(chip, names);
  return { class: "chip", "data-chip": chip.type.name, "data-label": words, ...(color === undefined ? {} : { "data-tint": color }), ...(isBroken ? { "data-broken": "true" } : {}) };
};
