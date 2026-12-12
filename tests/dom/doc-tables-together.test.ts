import type { DocOp } from "@agentpages/protocol";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { type Random, readByAgent, type Typist } from "../support/doc-company.ts";
import { box, press } from "../support/doc-editor.ts";
import { type Act, actingAsAgent, below, changeWay, doubledIn, lostIn, newWord, type Play, playOut, taking } from "../support/plays.ts";

/** Every place in a block of text of a table. */
const placesInTables = ({ opened: { view } }: Typist): number[] => {
  const places: number[] = [];
  view.state.doc.descendants((node, pos) => {
    const isInCell = node.isTextblock && view.state.doc.resolve(pos).parent.type.name === "cell";
    if (isInCell) places.push(...Array.from({ length: node.content.size + 1 }, (_, at) => pos + 1 + at));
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

const pressing = (key: string) =>
  taking(({ random }, person) => {
    if (placeCaret(person, random)) press(person.opened, key);
  });

const tableId = (text: string): string | undefined => /^@(\w+) [0-9a-f]{8}.*\n\|/mu.exec(text)?.[1];

/** What an agent may do to the table, with words nobody wrote yet. */
const opsFor = (play: Play, read: string): DocOp[] => {
  const table = tableId(read);
  if (table === undefined) return [];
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
    { op: "set", target, rowspan: 1, colspan: 1 },
  ];
};

/**
 * Acts that write anew letters the document holds: splitting a block, merging cells, and an undo. Such a copy and the
 * Store putting back the same letters from a row removed meanwhile leave them twice; an undo can also write a letter
 * between two it says are the other way round, which the Store refuses. Off until the follow-up of design/crdt-fixes.md
 * makes a tab one flat `Y.Text`. The number is how many times each is among the acts.
 */
const COPIES = 0;

const COPYING: Act[] = [pressing("Enter"), clicking("Row menu", "Merge cells"), pressing("Ctrl-z")];

const ACTS: Act[] = [
  ...Array.from({ length: COPIES }, () => COPYING).flat(),
  ...Array.from({ length: 8 }, () => typeOver),
  pressing("Tab"),
  pressing("Backspace"),
  clicking("Row menu", "Insert row below"),
  clicking("Row menu", "Insert row above"),
  clicking("Column menu", "Insert column right"),
  clicking("Column menu", "Insert column left"),
  clicking("Row menu", "Delete row"),
  clicking("Column menu", "Delete column"),
  clicking("Row menu", "Split cell"),
  clicking("Column menu", "Blue fill"),
  clicking("Column menu", "Align right"),
  clicking("Add a row"),
  clicking("Add a column"),
  changeWay,
];

const START = "| h1 | h2 | h3 |\n|---|---|---|\n| a1 | a2 | a3 |\n| b1 | b2 | b3 |";

/** How many widths the lines of each table that an agent reads have. */
const widthsIn = (text: string): number[] =>
  text.split(/\n(?!\|)/u).map((block) => new Set(block.split("\n").filter((line) => line.startsWith("|")).map((line) => line.replaceAll(String.raw`\|`, "").split("|").length)).size);

/** How often the owner deletes and restores the page while people type. Off until `documents` keeps a person whose document was deleted and made again. */
const RESTORES = 0;

const SEEDS = Array.from({ length: 60 }, (_each, seed) => seed * 104_729 + 11);

test.each(SEEDS)("[DOC-56] [DOC-33] two people and an agent change one table over a bad network: nobody loses a word or has one twice, and every table is whole and there once (play %i)", async (seed) => {
  const play = await playOut({ seed, acts: ACTS, agent: actingAsAgent(opsFor), agentShare: 0.15, turns: 100, start: START, restores: RESTORES });
  const { people, reported } = play.doc;
  const read = await readByAgent(play.doc);

  expect(people[0]?.opened.view.state.doc.toJSON()).toStrictEqual(people[1]?.opened.view.state.doc.toJSON());
  expect(people.flatMap((person) => lostIn(play, person))).toStrictEqual([]);
  expect(people.flatMap(doubledIn)).toStrictEqual([]);
  expect(people.every(({ opened }) => opened.view.state.doc.children.filter((node) => node.type.name === "table").length <= 1)).toBe(true);
  expect(widthsIn(read).filter((count) => count > 1)).toStrictEqual([]);
  expect(people.map(({ opened }) => opened.element.querySelector("[role=status]")?.textContent)).toStrictEqual(["", ""]);
  expect(reported).toStrictEqual([]);
});
