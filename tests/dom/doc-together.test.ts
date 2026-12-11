import type { DocOp } from "@agentpages/protocol";
import type { Node, ResolvedPos } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { expect, test } from "vitest";
import { asAgent, type Random, readByAgent, seeded, together, type Typist } from "../support/doc-company.ts";
import { page, paste, press } from "../support/doc-editor.ts";
import { docEdit } from "../support/documents.ts";
import type { LiveDoc, Way } from "../support/live-doc.ts";
import { inTurn } from "../support/store.ts";

/** The letters that were typed: each is another one, and none is of an alphabet. */
const typedIn = (text: string): string[] => Array.from(text).filter((letter) => (letter.codePointAt(0) ?? 0) >= 0x34_00);

const lettersIn = ({ opened }: Typist): Set<string> => new Set(typedIn(opened.view.state.doc.textContent));

const pageOf = ({ opened }: Typist): string[] => page(opened).map((line) => line.replaceAll("|", ""));

/** A play: what was typed, and what was taken back by whoever saw it. */
interface Play {
  doc: LiveDoc<Typist["opened"]>;
  random: Random;
  typed: Set<string>;
  removed: Set<string>;
}

const below = (random: Random, count: number): number => Math.floor(random() * count);

const posOf = (doc: Node, at: number): number => doc.children.slice(0, at).reduce((pos, { nodeSize }) => pos + nodeSize, 0);

const placeCaret = ({ opened: { view } }: Typist, random: Random): void => {
  const { doc } = view.state;
  const at = below(random, Math.min(4, doc.childCount));
  const start = posOf(doc, at) + 1;
  const inBlock = [0, doc.child(at).content.size, below(random, doc.child(at).content.size + 1)];
  const pos = start + (inBlock[below(random, 3)] ?? 0);
  view.dispatch(view.state.tr.setSelection(TextSelection.create(doc, pos)));
};

/** Letters that nobody typed yet. */
const newWord = ({ typed, random }: Play): string[] => {
  const word = Array.from({ length: 1 + below(random, 3) }, (_each, at) => String.fromCodePoint(0x34_00 + typed.size + at));
  word.forEach((letter) => { typed.add(letter); });
  return word;
};

const typeLetter = (play: Play, person: Typist): void => {
  placeCaret(person, play.random);
  const { view } = person.opened;
  newWord(play).forEach((letter) => {
    view.dispatch(view.state.tr.insertText(letter));
  });
};

const pasteBlocks = (play: Play, person: Typist): void => {
  placeCaret(person, play.random);
  const [first, second] = [newWord(play), newWord(play)].map((word) => word.join(""));
  paste(person.opened, { html: `<p>${first}</p><ul><li>${second}</li></ul>` });
};

/** Notes what is gone of what was there: whoever acted took it away. */
const note = ({ removed }: Play, [before, after]: [Set<string>, Set<string>]): void => {
  before.forEach((letter) => {
    if (!after.has(letter)) removed.add(letter);
  });
};

const taking =
  (act: (play: Play, person: Typist) => void) =>
  (play: Play, person: Typist): void => {
    const before = lettersIn(person);
    act(play, person);
    note(play, [before, lettersIn(person)]);
  };

const undo = taking((_, { opened }) => {
  press(opened, "Ctrl-z");
});

/** Puts the caret somewhere, and says where. */
const caretIn = (person: Typist, random: Random): { view: EditorView; $from: ResolvedPos } => {
  placeCaret(person, random);
  const { view } = person.opened;
  return { view, $from: view.state.selection.$from };
};

const erase = taking(({ random }, person) => {
  const { view, $from } = caretIn(person, random);
  view.dispatch(view.state.tr.delete($from.pos, Math.min($from.end(), $from.pos + 2)));
});

const moveBlock = ({ random }: Play, { opened: { view } }: Typist): void => {
  const { doc } = view.state;
  const block = doc.child(below(random, doc.childCount));
  const start = posOf(doc, doc.children.indexOf(block));
  const edit = view.state.tr.delete(start, start + block.nodeSize);
  view.dispatch(edit.insert(posOf(edit.doc, below(random, edit.doc.childCount + 1)), block));
};

/** What an agent may do, with words nobody wrote yet. */
const editsOf = (play: Play, blocks: string[]): DocOp[] => {
  const [word, more] = [newWord(play).join(""), newWord(play).join("")];
  const target = { blocks };
  return [
    { op: "insert", at: { root: true }, side: "end", content: { markdown: `- ${word}\n- ${more}` } },
    { op: "replace", target, content: { text: `${word} and ${more}` }, force: true },
    { op: "replace", target, content: { markdown: `## ${word}\n\n**${more}**` }, force: true },
    { op: "insert", at: target, side: "after", content: { markdown: `> ${word}\n\n${more}` } },
    { op: "delete", target, force: true },
  ];
};

/** An agent edits what it reads. What it offers to write and does not is as gone as what it takes away. */
const actAsAgent = async (play: Play): Promise<void> => {
  const before = await readByAgent(play.doc);
  const ids = [...before.matchAll(/^@(\w+) [0-9a-f]{8}$/gmu)].map(([, id = ""]) => id).filter((id) => id !== "root");
  const earlier = new Set(play.typed);
  const ops = editsOf(play, [ids[below(play.random, ids.length)] ?? "none"]);
  await asAgent(play.doc, docEdit(5000 + play.typed.size, ops[below(play.random, ops.length)]));
  const offered = [...play.typed].filter((letter) => !earlier.has(letter));
  note(play, [new Set([...typedIn(before), ...offered]), new Set(typedIn(await readByAgent(play.doc)))]);
};

const pressing =
  (...keys: string[]) =>
  ({ random }: Play, person: Typist): void => {
    placeCaret(person, random);
    keys.forEach((key) => {
      press(person.opened, key);
    });
  };

const joining = ({ random }: Play, person: Typist): void => {
  const { view, $from } = caretIn(person, random);
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, $from.start())));
  press(person.opened, "Backspace");
};

const WAYS: Way[] = ["up", "up", "up", "down", "deaf", "behind"];

const ACTS: ((play: Play, person: Typist) => void)[] = [
  ...Array.from({ length: 10 }, () => typeLetter),
  pressing("Enter"),
  pressing("Enter", "Tab"),
  pressing("Tab"),
  pressing("Shift-Tab"),
  pressing("Ctrl-Shift-9"),
  pressing("Ctrl-Enter"),
  pressing("Ctrl-Alt-2"),
  joining,
  joining,
  undo,
  undo,
  erase,
  pasteBlocks,
  moveBlock,
  ({ random }, person) => {
    person.way = WAYS[below(random, WAYS.length)] ?? "up";
  },
];

const turn = async (play: Play): Promise<void> => {
  const { doc, random } = play;
  const person = doc.people[below(random, doc.people.length)];
  if (random() < 0.1) await actAsAgent(play);
  else if (person !== undefined) ACTS[below(random, ACTS.length)]?.(play, person);
  if (random() < 0.5) await doc.pass(below(random, 400));
};

const played = async (seed: number): Promise<Play> => {
  const random = seeded(seed);
  const play: Play = { doc: await together(2, random), random, typed: new Set(), removed: new Set() };
  await inTurn(Array.from({ length: 120 }), () => turn(play));
  await play.doc.rest();
  return play;
};

/** What of a play should be there in the end and is not. */
const lostIn = ({ typed, removed }: Play, person: Typist): string[] => {
  const there = lettersIn(person);
  return [...typed].filter((letter) => !removed.has(letter) && !there.has(letter));
};

const storedIn = async ({ doc }: Play): Promise<string[]> => [...new Set(typedIn((await doc.stored())?.toJSON() ?? ""))].toSorted();

const SEEDS = Array.from({ length: 20 }, (_each, seed) => seed * 7919 + 3);

test.each(SEEDS)("[DOC-56] [LIVE-3] two people and an agent write one document over a bad network, and everyone has all of it (play %i)", async (seed) => {
  const play = await played(seed);
  const { people, reported } = play.doc;
  const [pages, stored] = [people.map(pageOf), await storedIn(play)];

  expect(pages[0]).toStrictEqual(pages[1]);
  expect(people.map((person) => [...lettersIn(person)].toSorted())).toStrictEqual([stored, stored]);
  expect(people.flatMap((person) => lostIn(play, person))).toStrictEqual([]);
  expect(reported).toStrictEqual([]);
});

/** Every person splits the first block at once, each after so many letters. */
const splitAll = ({ people }: LiveDoc<Typist["opened"]>, offsets: number[]): void => {
  people.forEach(({ opened }, at) => {
    const { view } = opened;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1 + (offsets[at] ?? 0))));
    press(opened, "Enter");
  });
};

/** A page with one line that two people see. */
const withLine = async (words: string, people = 2): Promise<LiveDoc<Typist["opened"]>> => {
  const doc = await together(people, seeded(5));
  const [first] = doc.people;
  first?.opened.view.dispatch(first.opened.view.state.tr.insertText(words, 1));
  await doc.rest();
  return doc;
};

test.each([[4, 4], [4, 8], [8, 4], [0, 4]])("[PROSE-19] two people who split one block at once, after %i and %i letters, do not see its words twice", async (...offsets) => {
  const doc = await withLine("one two three four");
  splitAll(doc, offsets);
  await doc.rest();

  expect(doc.people.map((person) => person.opened.view.state.doc.textContent)).toStrictEqual(Array.from({ length: 2 }, () => "one two three four"));
});

test.each([[4, 4, 4], [4, 4, 8], [0, 4, 8], [8, 4, 4]])("[PROSE-19] three people who split one block at once, after %i, %i and %i letters, one typing into what they split off first, see every letter once", async (...offsets) => {
  const doc = await withLine("one two three four", 3);
  splitAll(doc, offsets);
  const [first] = doc.people;
  first?.opened.view.dispatch(first.opened.view.state.tr.insertText("xyz"));
  await doc.rest();
  const texts = doc.people.map((person) => person.opened.view.state.doc.textContent);

  expect(texts.map((text) => Array.from(text).toSorted().join(""))).toStrictEqual(Array.from({ length: 3 }, () => Array.from("one two three fourxyz").toSorted().join("")));
  expect(new Set(doc.people.map((person) => page(person.opened).join(" / ").replaceAll("|", ""))).size).toBe(1);
});
