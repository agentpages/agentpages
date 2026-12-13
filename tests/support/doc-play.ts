import type { DocOp } from "@agentpages/protocol";
import type { Node, ResolvedPos } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import { asAgent, passForYjs, type Random, readByAgent, sameYjs, seeded, together, type Typist } from "./doc-company.ts";
import { paste, press } from "./doc-editor.ts";
import { docEdit } from "./documents.ts";
import { isObject } from "./json.ts";
import type { LiveDoc, Way } from "./live-doc.ts";
import { call, committed, inTurn, PAGE } from "./store.ts";

/** The letters that were typed: each is another one, and none is of an alphabet. */
export const typedIn = (text: string): string[] => Array.from(text).filter((letter) => (letter.codePointAt(0) ?? 0) >= 0x34_00);

export const lettersIn = ({ opened }: Typist): Set<string> => new Set(typedIn(opened.view.state.doc.textContent));

/** A play: what was typed, and what was taken back by whoever saw it. */
export interface Play {
  doc: LiveDoc<Typist["opened"]>;
  random: Random;
  typed: Set<string>;
  /** The first letter that is typed. The others follow it in Unicode. */
  first: number;
  removed: Set<string>;
  /** How many commits the agent made. */
  commits: number;
}

const below = (random: Random, count: number): number => Math.floor(random() * count);

const posOf = (doc: Node, at: number): number => doc.children.slice(0, at).reduce((pos, { nodeSize }) => pos + nodeSize, 0);

/** A place in the text, or the one before it when it is within a letter of two halves. */
const wholeFrom = (doc: Node, pos: number): number => (/[\uDC00-\uDFFF]/u.test(doc.textBetween(pos, Math.min(pos + 1, doc.content.size))) ? pos - 1 : pos);

const placeCaret = ({ opened: { view } }: Typist, random: Random): void => {
  const { doc } = view.state;
  const at = below(random, Math.min(4, doc.childCount));
  const start = posOf(doc, at) + 1;
  const inBlock = [0, doc.child(at).content.size, below(random, doc.child(at).content.size + 1)];
  const pos = wholeFrom(doc, start + (inBlock[below(random, 3)] ?? 0));
  view.dispatch(view.state.tr.setSelection(TextSelection.create(doc, pos)));
};

/** Letters that nobody typed yet. */
const newWord = ({ typed, random, first }: Play): string[] => {
  const word = Array.from({ length: 1 + below(random, 3) }, (_each, at) => String.fromCodePoint(first + typed.size + at));
  word.forEach((letter) => { typed.add(letter); });
  return word;
};

/** Types a word where the person's caret is, and returns it. */
const typeOn = (play: Play, { opened: { view } }: Typist): string => {
  const word = newWord(play);
  word.forEach((letter) => {
    view.dispatch(view.state.tr.insertText(letter));
  });
  return word.join("");
};

/** Types on where the person's caret is, and keeps all that each person said. */
export const goingOn =
  (said: Map<Typist, string>) =>
  (play: Play, person: Typist): void => {
    said.set(person, (said.get(person) ?? "") + typeOn(play, person));
  };

const typeLetter = (play: Play, person: Typist): void => {
  placeCaret(person, play.random);
  typeOn(play, person);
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
  view.dispatch(view.state.tr.delete($from.pos, wholeFrom(view.state.doc, Math.min($from.end(), $from.pos + 2))));
});

export const moveBlock = ({ random }: Play, { opened: { view } }: Typist): void => {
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

/** An agent edits what it reads, once all that was sent has arrived. What it offers to write and does not is as gone as what it takes away. */
export const actAsAgent = async (play: Play): Promise<void> => {
  await play.doc.pass(0);
  const before = await readByAgent(play.doc);
  const ids = [...before.matchAll(/^@(\w+) [0-9a-f]{8}$/gmu)].map(([, id = ""]) => id).filter((id) => id !== "root");
  const earlier = new Set(play.typed);
  const ops = editsOf(play, [ids[below(play.random, ids.length)] ?? "none"]);
  await asAgent(play.doc, docEdit(5000 + play.typed.size, ops[below(play.random, ops.length)]));
  const offered = [...play.typed].filter((letter) => !earlier.has(letter));
  note(play, [new Set([...typedIn(before), ...offered]), new Set(typedIn(await readByAgent(play.doc)))]);
};

/** An agent adds a block before all others, or after them. */
export const addAsAgent = async (play: Play): Promise<void> => {
  const side = play.random() < 0.5 ? "start" : "end";
  await asAgent(play.doc, docEdit(5000 + play.typed.size, { op: "insert", at: { root: true }, side, content: { text: newWord(play).join("") } }));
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

const BODY_MAIN = { collection: "body", id: "main" };

/** The revisions of the document, newest first. */
export const revisionsOf = async ({ doc }: Play): Promise<{ revision: number; deleted: boolean }[]> => {
  const answer = await call(doc.target, ["state_history", { pageId: PAGE, scope: "page", ...BODY_MAIN }]);
  return answer.kind === "result" && isObject(answer.result) && Array.isArray(answer.result.revisions) ? answer.result.revisions.filter(isRevision) : [];
};

const isRevision = (value: unknown): value is { revision: number; deleted: boolean } => isObject(value) && typeof value.revision === "number" && typeof value.deleted === "boolean";

/** An agent commits an op, once all that was sent has arrived. What the Store had and has no more is gone. */
const commitAsAgent = async (play: Play, op: Record<string, unknown>): Promise<void> => {
  await play.doc.pass(0);
  const before = new Set(typedIn(await readByAgent(play.doc)));
  play.commits += 1;
  await call(play.doc.target, committed(7000 + play.commits, [{ ...op, ...BODY_MAIN }]));
  note(play, [before, new Set(typedIn(await readByAgent(play.doc)))]);
};

export const deleteDoc = (play: Play): Promise<void> => commitAsAgent(play, { op: "delete" });

/** An agent restores the document as an earlier revision left it. What that revision lacked is gone. */
export const restoreDoc = async (play: Play): Promise<void> => {
  const [now, ...earlier] = await revisionsOf(play);
  const kept = earlier.filter(({ deleted }) => !deleted);
  const back = kept[below(play.random, kept.length)];
  if (now !== undefined && back !== undefined) await commitAsAgent(play, { op: "restore", revision: back.revision, ifRevision: now.revision });
};

const WAYS: Way[] = ["up", "up", "up", "down", "deaf", "behind"];

export const changeWay = ({ random }: Play, person: Typist): void => {
  person.way = WAYS[below(random, WAYS.length)] ?? "up";
};

export const ACTS: ((play: Play, person: Typist) => void)[] = [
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

/** What may happen in a turn: what the agent does, what people do, and how often the agent acts. */
interface Turns {
  agent: ((play: Play) => Promise<void>)[];
  people: ((play: Play, person: Typist) => void)[];
  often: number;
}

export const turnOf =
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

export const redo = taking((_, { opened }) => {
  press(opened, "Ctrl-y");
});

/** Who is there, for how many turns, and what happens in each. */
export interface Cast {
  viewers: readonly number[];
  turns: number;
  first?: number;
  turn: (play: Play, at: number) => Promise<void>;
}

export const playOf = async (seed: number, { viewers, turns, turn: taken, first = 0x34_00 }: Cast): Promise<Play> => {
  sameYjs(seed);
  const random = seeded(seed);
  const play: Play = { doc: await together(viewers, random), random, first, typed: new Set(), removed: new Set(), commits: 0 };
  await inTurn(Array.from({ length: turns }, (_each, at) => at), (at) => taken(play, at));
  await play.doc.rest();
  return play;
};

/** How many times each letter that was typed is there, when it is there more than once. */
const doubledIn = (text: string): string[] => {
  const letters = typedIn(text);
  return [...new Set(letters.filter((letter, at) => letters.indexOf(letter) !== at))];
};

/** What of a play should be there in the end and is not. */
export const lostIn = ({ typed, removed }: Play, person: Typist): string[] => {
  const there = lettersIn(person);
  return [...typed].filter((letter) => !removed.has(letter) && !there.has(letter));
};

const textsOf = async ({ doc }: Play): Promise<string[]> => [...doc.people.map(({ opened }) => opened.view.state.doc.textContent), (await doc.stored())?.toJSON() ?? ""];

/** What went wrong in a play where nothing did. */
export const NOTHING = { lost: [], doubled: [], readOnly: 0, reported: [] };

/** What went wrong in a play: letters that are lost or doubled, people who may not write any more, and what callbacks threw. */
export const wrongIn = async (play: Play): Promise<unknown> => ({
  lost: play.doc.people.flatMap((person) => lostIn(play, person)),
  doubled: (await textsOf(play)).flatMap(doubledIn),
  readOnly: play.doc.people.filter(({ opened }) => !opened.view.editable).length,
  reported: play.doc.reported,
});
