import type { DocOp } from "@agentpages/protocol";
import { asAgent, type Random, readByAgent, seeded, together, type Typist } from "./doc-company.ts";
import { docEdit } from "./documents.ts";
import type { LiveDoc, Way } from "./live-doc.ts";
import { inTurn } from "./store.ts";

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
export const note = ({ removed }: Play, [before, after]: [Iterable<string>, Set<string>]): void => {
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
}

const turn = async (play: Play, { acts, agent, agentShare }: Plot): Promise<void> => {
  const { doc, random } = play;
  const person = doc.people[below(random, doc.people.length)];
  if (random() < agentShare) await agent(play);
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
