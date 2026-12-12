import type { DocOp } from "@agentpages/protocol";
import type { Node, ResolvedPos } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { expect, test } from "vitest";
import { type Random, seeded, together, type Typist } from "../support/doc-company.ts";
import { page, paste, press } from "../support/doc-editor.ts";
import type { LiveDoc } from "../support/live-doc.ts";
import { type Act, actingAsAgent, below, changeWay, lettersIn, lostIn, newWord, type Play, playOut, taking, typedIn } from "../support/plays.ts";

const pageOf = ({ opened }: Typist): string[] => page(opened).map((line) => line.replaceAll("|", ""));

const posOf = (doc: Node, at: number): number => doc.children.slice(0, at).reduce((pos, { nodeSize }) => pos + nodeSize, 0);

const placeCaret = ({ opened: { view } }: Typist, random: Random): void => {
  const { doc } = view.state;
  const at = below(random, Math.min(4, doc.childCount));
  const start = posOf(doc, at) + 1;
  const inBlock = [0, doc.child(at).content.size, below(random, doc.child(at).content.size + 1)];
  const pos = start + (inBlock[below(random, 3)] ?? 0);
  view.dispatch(view.state.tr.setSelection(TextSelection.create(doc, pos)));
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

/** What an agent may do to a block that it read. */
const opsFor = (play: Play, read: string): DocOp[] => {
  const ids = [...read.matchAll(/^@(\w+) [0-9a-f]{8}$/gmu)].map(([, id = ""]) => id).filter((id) => id !== "root");
  return editsOf(play, [ids[below(play.random, ids.length)] ?? "none"]);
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

const ACTS: Act[] = [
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
  changeWay,
];

const played = (seed: number): Promise<Play> => playOut({ seed, acts: ACTS, agent: actingAsAgent(opsFor), agentShare: 0.1, turns: 120 });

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
