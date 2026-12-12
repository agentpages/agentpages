import type { DocOp } from "@agentpages/protocol";
import type { Node, ResolvedPos } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { asAgent, passForYjs, type Random, readByAgent, sameYjs, seeded, together, type Typist } from "../support/doc-company.ts";
import { page, paste, press } from "../support/doc-editor.ts";
import { docEdit } from "../support/documents.ts";
import type { LiveDoc, Way } from "../support/live-doc.ts";
import { isObject } from "../support/json.ts";
import { call, committed, inTurn, PAGE } from "../support/store.ts";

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
  /** How many commits the agent made. */
  commits: number;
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
const caretIn = (person: Typist, random: Random): { view: Typist["opened"]["view"]; $from: ResolvedPos } => {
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

/** What may happen in a turn: what the agent does, what people do, and how often the agent acts. */
interface Turns {
  agent: ((play: Play) => Promise<void>)[];
  people: ((play: Play, person: Typist) => void)[];
  often: number;
}

const turnOf =
  ({ agent, people, often }: Turns) =>
  async (play: Play): Promise<void> => {
    const { doc, random } = play;
    const person = doc.people[below(random, doc.people.length)];
    if (random() < often) await agent[below(random, agent.length)]?.(play);
    else if (person !== undefined) people[below(random, people.length)]?.(play, person);
    const ms = random() < 0.5 ? below(random, 400) : 0;
    passForYjs(ms);
    await doc.pass(ms);
  };

const turn = turnOf({ agent: [actAsAgent], people: ACTS, often: 0.1 });

const played = async (seed: number): Promise<Play> => {
  sameYjs(seed);
  const random = seeded(seed);
  const play: Play = { doc: await together(2, random), random, typed: new Set(), removed: new Set(), commits: 0 };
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

const redo = taking((_, { opened }) => {
  press(opened, "Ctrl-y");
});

const BODY_MAIN = { collection: "body", id: "main" };

/** The revisions of the document, newest first. */
const revisionsOf = async ({ doc }: Play): Promise<{ revision: number; deleted: boolean }[]> => {
  const answer = await call(doc.target, ["state_history", { pageId: PAGE, scope: "page", ...BODY_MAIN }]);
  return answer.kind === "result" && isObject(answer.result) && Array.isArray(answer.result.revisions) ? answer.result.revisions.filter(isRevision) : [];
};

const isRevision = (value: unknown): value is { revision: number; deleted: boolean } => isObject(value) && typeof value.revision === "number" && typeof value.deleted === "boolean";

/** An agent commits an op. What the Store had and has no more is gone. */
const commitAsAgent = async (play: Play, op: Record<string, unknown>): Promise<void> => {
  const before = new Set(typedIn(await readByAgent(play.doc)));
  play.commits += 1;
  await call(play.doc.target, committed(7000 + play.commits, [{ ...op, ...BODY_MAIN }]));
  note(play, [before, new Set(typedIn(await readByAgent(play.doc)))]);
};

const deleteDoc = (play: Play): Promise<void> => commitAsAgent(play, { op: "delete" });

/** An agent restores the document as an earlier revision left it. What that revision lacked is gone. */
const restoreDoc = async (play: Play): Promise<void> => {
  const [now, ...earlier] = await revisionsOf(play);
  const kept = earlier.filter(({ deleted }) => !deleted);
  const back = kept[below(play.random, kept.length)];
  if (now !== undefined && back !== undefined) await commitAsAgent(play, { op: "restore", revision: back.revision, ifRevision: now.revision });
};

const turnOfThree = turnOf({ agent: [actAsAgent, actAsAgent, deleteDoc, restoreDoc], people: [...ACTS.filter((act) => act !== moveBlock), redo], often: 0.08 });

/** How many times each letter that was typed is there, when it is there more than once. */
const doubledIn = (text: string): string[] => {
  const letters = typedIn(text);
  return [...new Set(letters.filter((letter, at) => letters.indexOf(letter) !== at))];
};

const playOfThree = async (seed: number): Promise<{ lost: string[]; doubled: string[] }> => {
  sameYjs(seed);
  const random = seeded(seed);
  const play: Play = { doc: await together(3, random), random, typed: new Set(), removed: new Set(), commits: 0 };
  await inTurn(Array.from({ length: 120 }), () => turnOfThree(play));
  await play.doc.rest();
  const texts = [...play.doc.people.map(({ opened }) => opened.view.state.doc.textContent), (await play.doc.stored())?.toJSON() ?? ""];
  return { lost: play.doc.people.flatMap((person) => lostIn(play, person)), doubled: texts.flatMap(doubledIn) };
};

const PLAYS_OF_THREE = [19_728_989_469, ...Array.from({ length: 20 }, (_each, seed) => seed * 104_729 + 11)];

test.each(PLAYS_OF_THREE)("[PROSE-19] [LIVE-9] three people who type, split, join, undo and redo while an agent edits, deletes and restores, lose and double no letter (play %i)", async (seed) => {
  expect(await playOfThree(seed)).toStrictEqual({ lost: [], doubled: [] });
});
