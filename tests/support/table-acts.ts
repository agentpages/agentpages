import type { DocOp } from "@agentpages/protocol";
import { TextSelection } from "prosemirror-state";
import type { Random, Typist } from "./doc-company.ts";
import { box, press } from "./doc-editor.ts";
import { actingAsAgent } from "./play-agent.ts";
import { type Act, taking, wholeLetter } from "./play-people.ts";
import { below, newWord, type Play } from "./play.ts";

/** Every place in a block of text of a table. */
const placesInTables = ({ opened: { view } }: Typist): number[] => {
  const places: number[] = [];
  view.state.doc.descendants((node, pos) => {
    const isInCell = node.isTextblock && view.state.doc.resolve(pos).parent.type.name === "cell";
    if (isInCell) places.push(...Array.from({ length: node.content.size + 1 }, (_, at) => wholeLetter(view.state.doc, pos + 1 + at)));
    return !node.isTextblock;
  });
  return places;
};

const placeCaret = (person: Typist, random: Random): boolean => {
  const places = placesInTables(person);
  const { view } = person.opened;
  if (places.length === 0) return false;
  box(person.opened).focus();
  const [anchor = 0, head = anchor] = random() < 0.2 ? [places[below(random, places.length)], places[below(random, places.length)]] : [places[below(random, places.length)]];
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, anchor, head)));
  return true;
};

const typeWord = (play: Play, person: Typist): void => {
  if (!placeCaret(person, play.random)) return;
  const { view } = person.opened;
  const word = newWord(play).join("");
  const { from, to } = view.state.selection;
  const isTaken = view.someProp("handleTextInput", (handle) => handle(view, from, to, word, () => view.state.tr.insertText(word, from, to))) === true;
  if (!isTaken) view.dispatch(view.state.tr.insertText(word));
};

/** Typing over what is selected takes it away, as the editor takes what a person types. */
const typeOver = taking(typeWord);

const clicking = (...names: string[]) =>
  taking(({ random }, person) => {
    if (!placeCaret(person, random)) return;
    for (const name of names) {
      const found = [...person.opened.element.querySelectorAll("button")].find((button) => button.getAttribute("aria-label") === name && button.closest("[hidden]") === null);
      found?.click();
    }
  });

const pressing = (...keys: string[]): Act =>
  taking(({ random }, person) => {
    if (placeCaret(person, random)) keys.forEach((key) => { press(person.opened, key); });
  });

/** What a person does in a table, and to it. */
export const TABLE_ACTS: readonly Act[] = [
  ...Array.from({ length: 8 }, () => typeOver),
  pressing("Enter"),
  pressing("Tab"),
  pressing("Backspace"),
  pressing("Ctrl-z"),
  pressing("Ctrl-y"),
  clicking("Row menu", "Merge cells"),
  clicking("Row menu", "Split cell"),
  clicking("Row menu", "Insert row below"),
  clicking("Row menu", "Insert row above"),
  clicking("Row menu", "Delete row"),
  clicking("Column menu", "Insert column right"),
  clicking("Column menu", "Insert column left"),
  clicking("Column menu", "Delete column"),
  clicking("Column menu", "Blue fill"),
  clicking("Column menu", "Align right"),
  clicking("Add a row"),
  clicking("Add a column"),
];

const opsOn = (play: Play, table: string): DocOp[] => {
  const [row, col] = [1 + below(play.random, 3), 1 + below(play.random, 3)];
  const word = newWord(play).join("");
  const target = { blocks: [table], row, col };
  return [
    { op: "replace", target, content: { text: word }, force: true },
    { op: "insert", at: target, side: "end", content: { text: ` ${word}` } },
    { op: "insert", at: { blocks: [table], row }, side: "after", content: { markdown: `| ${word} |` } },
    { op: "insert", at: { blocks: [table], col }, side: "before", content: { markdown: word } },
    { op: "delete", target: { blocks: [table], col }, force: true },
    { op: "delete", target: { blocks: [table], row }, force: true },
    { op: "set", target, colspan: 2 },
    { op: "set", target, rowspan: 2 },
    { op: "set", target, rowspan: 1, colspan: 1 },
  ];
};

/** An agent changes a table, with words nobody wrote yet, or writes one when there is none. */
export const changeTable = actingAsAgent({
  takes: true,
  opsOf: (play, blocks) => {
    const table = blocks.find(({ isTable }) => isTable);
    return table === undefined ? [{ op: "insert", at: { root: true }, side: "end", content: { markdown: TABLE } }] : opsOn(play, table.id);
  },
});

/** A table that a play starts with. */
export const TABLE = "| h1 | h2 | h3 |\n|---|---|---|\n| a1 | a2 | a3 |\n| b1 | b2 | b3 |";
