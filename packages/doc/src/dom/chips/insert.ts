import { freshId } from "@agentpages/prose";
import { type DocEnum, ENUMS } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { Edit } from "../keys/edits.js";
import type { InsertChoice } from "../menus/choices.js";
import { schema } from "../schema/schema.js";
import { type ChipSetup, openChip } from "./chips.js";

const twoDigits = (count: number): string => String(count).padStart(2, "0");

/** The day it is where the person is. */
const today = (): string => {
  const now = new Date();
  return `${String(now.getFullYear())}-${twoDigits(now.getMonth() + 1)}-${twoDigits(now.getDate())}`;
};

/** Puts a chip at the caret, and opens its menu. */
const insertChip =
  (chipOf: () => Node | undefined): Edit =>
  (state) => {
    const chip = chipOf();
    return chip === undefined ? undefined : openChip(state.tr.replaceSelectionWith(chip), state.selection.from);
  };

/** The first list of choices, or a new one of the usual choices. */
const listFor = ({ shelf, random }: ChipSetup): DocEnum => {
  const [first] = shelf.names().enums;
  if (first !== undefined) return first;
  const id = freshId(new Set(), random);
  const list: DocEnum = { id, name: "Status", options: [{ id: "todo", name: "To do" }, { id: "doing", name: "Doing", color: "yellow" }, { id: "done", name: "Done", color: "green" }] };
  void shelf.commit([{ op: "put", collection: ENUMS, id, data: { name: list.name, options: list.options.map((option) => ({ ...option })) } }]);
  return list;
};

/** A mention of whoever reads, or of the first person who opened the document. */
const mentionOf = ({ shelf }: ChipSetup): Node | undefined => {
  const { viewer, people } = shelf.names();
  const id = viewer?.id ?? people[0]?.id;
  return id === undefined ? undefined : schema.nodes.mention.create({ id });
};

const firstTabOf = ({ shelf }: ChipSetup): Node | undefined => {
  for (const tab of shelf.names().tabs) return schema.nodes.tab.create({ tab: tab.id });
  return undefined;
};

/** The chips that the slash menu inserts. */
export const chipChoices = (setup: ChipSetup): InsertChoice[] => [
  { label: "Date", sign: "▦", words: "day today calendar", edit: insertChip(() => schema.nodes.date.create({ day: today() })) },
  { label: "Mention", sign: "@", words: "person people someone", edit: insertChip(() => mentionOf(setup)) },
  { label: "Dropdown", sign: "▾", words: "choice status select pick", edit: insertChip(() => schema.nodes.pick.create({ enum: listFor(setup).id, option: "" })) },
  { label: "Link to tab", icon: "link", words: "tab page", edit: insertChip(() => firstTabOf(setup)) },
];
