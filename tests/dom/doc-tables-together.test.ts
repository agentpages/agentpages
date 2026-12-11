import type { DocOp } from "@agentpages/protocol";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { asAgent, type Random, readByAgent, seeded, together, type Typist } from "../support/doc-company.ts";
import { box, press } from "../support/doc-editor.ts";
import { docEdit, writing } from "../support/documents.ts";
import type { LiveDoc, Way } from "../support/live-doc.ts";
import { inTurn } from "../support/store.ts";

/** The letters that were typed: each is another one, and none is of an alphabet. */
const typedIn = (text: string): string[] => Array.from(text).filter((letter) => (letter.codePointAt(0) ?? 0) >= 0x34_00);

const lettersIn = ({ opened }: Typist): Set<string> => new Set(typedIn(opened.view.state.doc.textContent));

interface Play {
  doc: LiveDoc<Typist["opened"]>;
  random: Random;
  typed: Set<string>;
  removed: Set<string>;
  /** How many calls the agent made. */
  calls: number;
}

const below = (random: Random, count: number): number => Math.floor(random() * count);

/** Letters that nobody typed yet. */
const newWord = ({ typed, random }: Play): string => {
  const word = Array.from({ length: 1 + below(random, 3) }, (_each, at) => String.fromCodePoint(0x34_00 + typed.size + at));
  word.forEach((letter) => { typed.add(letter); });
  return word.join("");
};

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
  view.dispatch(view.state.tr.insertText(newWord(play)));
};

/** Notes what is gone of what was there: whoever acted took it away. */
const taking =
  (act: (play: Play, person: Typist) => void) =>
  (play: Play, person: Typist): void => {
    const before = lettersIn(person);
    act(play, person);
    const after = lettersIn(person);
    before.forEach((letter) => {
      if (!after.has(letter)) play.removed.add(letter);
    });
  };

/** Typing over what is selected takes it away. */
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
const opsFor = (play: Play, table: string): DocOp[] => {
  const [row, col] = [1 + below(play.random, 3), 1 + below(play.random, 3)];
  const word = newWord(play);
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

/** An agent edits what it reads. What it offers to write and does not is as gone as what it takes away. */
const actAsAgent = async (play: Play): Promise<void> => {
  const before = await readByAgent(play.doc);
  const table = tableId(before);
  if (table === undefined) return;
  const earlier = new Set(play.typed);
  const ops = opsFor(play, table);
  play.calls += 1;
  await asAgent(play.doc, docEdit(5000 + play.calls, ops[below(play.random, ops.length)]));
  const offered = [...play.typed].filter((letter) => !earlier.has(letter));
  const after = new Set(typedIn(await readByAgent(play.doc)));
  for (const letter of [...typedIn(before), ...offered]) if (!after.has(letter)) play.removed.add(letter);
};

const WAYS: Way[] = ["up", "up", "up", "down", "deaf", "behind"];

const ACTS: ((play: Play, person: Typist) => void)[] = [
  ...Array.from({ length: 8 }, () => typeOver),
  pressing("Tab"),
  pressing("Enter"),
  pressing("Backspace"),
  pressing("Ctrl-z"),
  clicking("Row menu", "Insert row below"),
  clicking("Row menu", "Insert row above"),
  clicking("Column menu", "Insert column right"),
  clicking("Column menu", "Insert column left"),
  clicking("Row menu", "Delete row"),
  clicking("Column menu", "Delete column"),
  clicking("Row menu", "Merge cells"),
  clicking("Row menu", "Split cell"),
  clicking("Column menu", "Blue fill"),
  clicking("Column menu", "Align right"),
  clicking("Add a row"),
  clicking("Add a column"),
  ({ random }, person) => {
    person.way = WAYS[below(random, WAYS.length)] ?? "up";
  },
];

const turn = async (play: Play): Promise<void> => {
  const { doc, random } = play;
  const person = doc.people[below(random, doc.people.length)];
  const pick = below(random, ACTS.length);
  if (random() < 0.15) await actAsAgent(play);
  else if (person !== undefined) ACTS[pick]?.(play, person);
  if (random() < 0.5) await doc.pass(below(random, 400));
};


const START = "| h1 | h2 | h3 |\n|---|---|---|\n| a1 | a2 | a3 |\n| b1 | b2 | b3 |";

const played = async (seed: number): Promise<Play> => {
  const random = seeded(seed);
  const play: Play = { doc: await together(2, random), random, typed: new Set(), removed: new Set(), calls: 0 };
  await asAgent(play.doc, writing(4999, START));
  await play.doc.rest();
  await inTurn(Array.from({ length: 100 }), () => turn(play));
  await play.doc.rest();
  return play;
};

const lostIn = ({ typed, removed }: Play, person: Typist): string[] => {
  const there = lettersIn(person);
  return [...typed].filter((letter) => !removed.has(letter) && !there.has(letter));
};

/** How wide each line of every table that an agent reads is. */
const widthsIn = (text: string): Set<number> =>
  new Set(text.split("\n").filter((line) => line.startsWith("|")).map((line) => line.replaceAll(String.raw`\|`, "").split("|").length));

const SEEDS = Array.from({ length: 24 }, (_each, seed) => seed * 104_729 + 11);

test.each(SEEDS)("[DOC-56] [DOC-33] two people and an agent change one table over a bad network: nobody loses a word, and every table is whole (play %i)", async (seed) => {
  const play = await played(seed);
  const { people, reported } = play.doc;
  const read = await readByAgent(play.doc);

  expect(people[0]?.opened.view.state.doc.toJSON()).toStrictEqual(people[1]?.opened.view.state.doc.toJSON());
  expect(people.flatMap((person) => lostIn(play, person))).toStrictEqual([]);
  expect(widthsIn(read).size).toBeLessThanOrEqual(1);
  expect(people.map(({ opened }) => opened.element.querySelector("[role=status]")?.textContent)).toStrictEqual(["", ""]);
  expect(reported).toStrictEqual([]);
});
