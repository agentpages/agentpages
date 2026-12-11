import type { DocOp } from "@agentpages/protocol";
import { asAgent, type Random, readByAgent, seeded, together, type Typist } from "./doc-company.ts";
import { docEdit } from "./documents.ts";
import type { LiveDoc, Way } from "./live-doc.ts";
import { call, inTurn, op, PAGE } from "./store.ts";

/** The letters that were typed: each is another one, and none is of an alphabet. */
export const typedIn = (text: string): string[] => Array.from(text).filter((letter) => (letter.codePointAt(0) ?? 0) >= 0x34_00);

export const lettersIn = ({ opened }: Typist): Set<string> => new Set(typedIn(opened.view.state.doc.textContent));

/** A play: what was typed, and what was taken back by whoever saw it. */
export interface Play {
  doc: LiveDoc<Typist["opened"]>;
  random: Random;
  typed: Set<string>;
  removed: Set<string>;
}

/** What a person does in a play. */
export type Act = (play: Play, person: Typist) => void;

export const below = (random: Random, count: number): number => Math.floor(random() * count);

/** Letters that nobody typed yet. */
export const newWord = ({ typed, random }: Play): string[] => {
  const word = Array.from({ length: 1 + below(random, 3) }, (_each, at) => String.fromCodePoint(0x34_00 + typed.size + at));
  word.forEach((letter) => { typed.add(letter); });
  return word;
};

/** Notes what is gone of what was there: whoever acted took it away. */
const note = ({ removed }: Play, [before, after]: [Iterable<string>, Set<string>]): void => {
  for (const letter of before) if (!after.has(letter)) removed.add(letter);
};

/** An act whose taking away of letters is seen by whoever does it. */
export const taking =
  (act: Act): Act =>
  (play, person) => {
    const before = lettersIn(person);
    act(play, person);
    note(play, [before, lettersIn(person)]);
  };

const WAYS: Way[] = ["up", "up", "up", "down", "deaf", "behind"];

/** The network of a person gets better or worse. */
export const changeWay: Act = ({ random }, person) => {
  person.way = WAYS[below(random, WAYS.length)] ?? "up";
};

/** An agent edits what it reads, with an op of those offered. What it offers to write and does not is as gone as what it takes away. */
export const actingAsAgent =
  (opsFor: (play: Play, read: string) => DocOp[]) =>
  async (play: Play): Promise<void> => {
    const before = await readByAgent(play.doc);
    const earlier = new Set(play.typed);
    const ops = opsFor(play, before);
    if (ops.length === 0) return;
    await asAgent(play.doc, docEdit(5000 + play.typed.size, ops[below(play.random, ops.length)]));
    const offered = [...play.typed].filter((letter) => !earlier.has(letter));
    note(play, [[...typedIn(before), ...offered], new Set(typedIn(await readByAgent(play.doc)))]);
  };

/** How a play goes. */
export interface Plot {
  seed: number;
  acts: readonly Act[];
  agent: (play: Play) => Promise<void>;
  /** How often the agent acts in place of a person. */
  agentShare: number;
  turns: number;
  /** What the agent writes before the play starts. */
  start?: string;
  /** How often the owner deletes the document and brings it back while people type, in place of the agent. */
  restores?: number;
}

const MAIN_TEXT = { pageId: PAGE, scope: "page", collection: "body", id: "main" };

const revisionOf = (answer: unknown): number => Number(/"revision":(\d+)/u.exec(JSON.stringify(answer))?.[1] ?? 0);

/** The owner deletes the document and brings it back as it was, at once, so that every person reads it again. */
const deletedAndRestored = async ({ doc, typed }: Play): Promise<void> => {
  const ways = doc.people.map(({ way }) => way);
  for (const person of doc.people) person.way = "down";
  const revision = revisionOf(await call(doc.target, ["state_get", MAIN_TEXT]));
  await call(doc.target, ["state_commit", { pageId: PAGE, scope: "page", opId: op(7000 + typed.size), ops: [{ op: "delete", collection: "body", id: "main" }] }]);
  await call(doc.target, ["state_commit", { pageId: PAGE, scope: "page", opId: op(8000 + typed.size), ops: [{ op: "restore", collection: "body", id: "main", revision, ifRevision: revision + 1 }] }]);
  doc.people.forEach((person, at) => {
    person.way = ways[at] ?? "up";
  });
};

/** The agent acts, or now and then the owner, in place of the agent. */
const agentActs = async (play: Play, { agent, restores = 0 }: Plot): Promise<void> => {
  await (restores > 0 && play.random() < restores ? deletedAndRestored(play) : agent(play));
};

const turn = async (play: Play, plot: Plot): Promise<void> => {
  const { acts, agentShare } = plot;
  const { doc, random } = play;
  const person = doc.people[below(random, doc.people.length)];
  if (random() < agentShare) await agentActs(play, plot);
  else if (person !== undefined) acts[below(random, acts.length)]?.(play, person);
  if (random() < 0.5) await doc.pass(below(random, 400));
};

/** Two people and an agent play out a plot, and then everything they wrote reaches everyone. */
export const playOut = async (plot: Plot): Promise<Play> => {
  const random = seeded(plot.seed);
  const play: Play = { doc: await together(2, random), random, typed: new Set(), removed: new Set() };
  if (plot.start !== undefined) await asAgent(play.doc, docEdit(4999, { op: "insert", at: { root: true }, side: "end", content: { markdown: plot.start } }));
  await play.doc.rest();
  await inTurn(Array.from({ length: plot.turns }), () => turn(play, plot));
  await play.doc.rest();
  return play;
};

/** What of a play should be there in the end and is not. */
export const lostIn = ({ typed, removed }: Play, person: Typist): string[] => {
  const there = lettersIn(person);
  return [...typed].filter((letter) => !removed.has(letter) && !there.has(letter));
};

/** The letters that someone has more than once. Nothing that was typed once is ever there twice. */
export const doubledIn = ({ opened }: Typist): string[] => {
  const letters = typedIn(opened.view.state.doc.textContent);
  return letters.filter((letter, at) => letters.indexOf(letter) !== at);
};

