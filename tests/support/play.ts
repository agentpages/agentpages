import { asAgent, passForYjs, type Random, readByAgent, sameYjs, seeded, together, type Typist } from "./doc-company.ts";
import { runsIn } from "@agentpages/prose";
import * as Y from "yjs";
import { page } from "./doc-editor.ts";
import { docEdit } from "./documents.ts";
import { isObject } from "./json.ts";
import type { LiveDoc } from "./live-doc.ts";
import { call, committed, inTurn } from "./store.ts";
import { openTab, SECOND, SECOND_TAB } from "./tab-acts.ts";

/** The letter that is typed after some others: each is another one, and none is of an alphabet. */
export type Alphabet = (count: number) => string;

export const HAN: Alphabet = (count) => String.fromCodePoint(0x34_00 + count);

/** Emoji that share the first of their two halves, as those that a person picks from one palette do. */
export const EMOJI: Alphabet = (count) => String.fromCodePoint(0x1_f3_00 + count);

/** Every fourth letter is an emoji, which is two places of a text. */
const WITH_EMOJI: Alphabet = (count) => (count % 4 === 3 ? EMOJI(count) : HAN(count));

/** The letters that were typed. Markdown writes some of them as numbers. */
export const wordsIn = (text: string): string[] => text.replaceAll(/&#x([0-9a-f]+);/giu, (...[, code]) => String.fromCodePoint(Number.parseInt(String(code), 16))).match(/[\u{3400}-\u{9FFF}\u{1F300}-\u{1FAFF}]/gu) ?? [];

/** The atoms of a text, each by the note it names. No two that were made name one note. */
export const atomsIn = (text: string): string[] => [...text.matchAll(/\[\^(\w+)\](?!:(?!date\[))/gu)].map(([, note = ""]) => note);

/** The chips of a text. In a play each is a date of a year of its own, and a person who changes it picks another day of that year. */
const yearsIn = (text: string): string[] => [...text.matchAll(/:date\[(\d{4})-/gu)].map(([, year = ""]) => year);

/** All that was typed, the atoms too. */
export const typedIn = (text: string): string[] => [...wordsIn(text), ...atomsIn(text), ...yearsIn(text)];

/** An atom as Markdown has it: a date, or the number of a footnote. */
const atomText = ({ day, note }: Record<string, unknown>): string => (typeof day === "string" ? `:date[${day}]` : `[^${String(note)}]`);

/** A document as a person has it, with its atoms as Markdown has them. */
export const textOf = ({ opened: { view } }: Typist): string => {
  const { doc } = view.state;
  return doc.textBetween(0, doc.content.size, "", ({ attrs, isInline }) => (isInline ? atomText(attrs) : ""));
};

/** The text of a tab in the Store, with its atoms as Markdown has them. */
export const storedIn = async ({ doc }: Play, tab = "main"): Promise<string> => {
  const body = await doc.stored(tab);
  const ops = body === undefined ? [] : runsIn(body).flatMap((run) => run.ops);
  return ops.map(({ insert }) => (isObject(insert) ? atomText(insert) : String(insert))).join("");
};

export const lettersIn = (person: Typist): Set<string> => new Set(typedIn(textOf(person)));

export const pageOf = ({ opened }: Typist): string[] => page(opened).map((line) => line.replaceAll("|", ""));

/** A play: what was typed, and what was taken back by whoever saw it. */
export interface Play {
  doc: LiveDoc<Typist["opened"]>;
  random: Random;
  alphabet: Alphabet;
  typed: Set<string>;
  removed: Set<string>;
  /** How many commits the agent made. */
  commits: number;
  /** The tabs of the document, and the one the agent works in. */
  tabs: readonly string[];
  tab: string;
}

export const below = (random: Random, count: number): number => Math.floor(random() * count);

/** Letters that nobody typed yet. */
export const newWord = ({ typed, random, alphabet }: Play): string[] => {
  const word = Array.from({ length: 1 + below(random, 3) }, (_each, at) => alphabet(typed.size + at));
  word.forEach((letter) => { typed.add(letter); });
  return word;
};

/** Notes what is gone of what was there: whoever acted took it away. */
export const note = ({ removed }: Play, [before, after]: [Set<string>, Set<string>]): void => {
  before.forEach((letter) => {
    if (!after.has(letter)) removed.add(letter);
  });
};

/** What may happen in a turn: what the agent does, what people do, and how often the agent acts. */
export interface Turns {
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

/** A play to run: who has the document open, for how many turns, and what happens in each. The same seed is the same play. */
export interface Setting {
  seed: number;
  /** The viewer of each page. The same one twice has it open in two tabs. */
  viewers: readonly number[];
  turns?: number;
  turn: (play: Play, at: number) => Promise<void>;
  alphabet?: Alphabet;
  /** What the agent writes before anyone else does. */
  start?: string;
  /** Whether the document has a second tab. */
  hasTabs?: boolean;
}

/** Makes Yjs the same in every run. It cannot be when it was loaded before what makes it so. */
const sameFrom = (seed: number): void => {
  sameYjs(seed);
  const { clientID } = new Y.Doc();
  sameYjs(seed);
  if (new Y.Doc().clientID !== clientID) throw new Error("Import the play before Yjs, or it is another one in every run.");
  sameYjs(seed);
};

/** Plays all turns, and lets everything arrive. */
export const played = async ({ seed, viewers, turns = 120, turn, alphabet = WITH_EMOJI, start, hasTabs = false }: Setting): Promise<Play> => {
  sameFrom(seed);
  const random = seeded(seed);
  const play: Play = { doc: await together(viewers, random), random, alphabet, typed: new Set(), removed: new Set(), commits: 0, tabs: hasTabs ? ["main", SECOND] : ["main"], tab: "main" };
  if (hasTabs) {
    await call(play.doc.target, committed(6999, [SECOND_TAB]));
    await play.doc.rest();
  }
  if (start !== undefined) await asAgent(play.doc, docEdit(4999, { op: "insert", at: { root: true }, side: "end", content: { markdown: start } }));
  await inTurn([...Array.from({ length: turns }).keys()], (at) => turn(play, at));
  await play.doc.rest();
  return play;
};

/** What of a play should be in a text in the end and is not. */
const lostFrom = ({ typed, removed }: Play, text: string): string[] => {
  const there = new Set(typedIn(text));
  return [...typed].filter((letter) => !removed.has(letter) && !there.has(letter));
};

export const lostIn = (play: Play, person: Typist): string[] => lostFrom(play, textOf(person));

/** How many times each letter that was typed is there, when it is there more than once. */
const doubledIn = (text: string): string[] => {
  const letters = typedIn(text);
  return [...new Set(letters.filter((letter, at) => letters.indexOf(letter) !== at))];
};

/** What went wrong in a play. */
interface Faults {
  lost: string[];
  doubled: string[];
  /** The letters that the Store has and an agent does not read. */
  unread: string[];
  /** Whether people see different pages. */
  apart: boolean;
  /** How many people may not write any more. */
  readOnly: number;
  /** What callbacks of a page threw. */
  reported: unknown[];
}

export const NO_FAULTS: Faults = { lost: [], doubled: [], unread: [], apart: false, readOnly: 0, reported: [] };

/** A tab as it is in the end: for each person, in the Store, and for an agent. */
interface Seen {
  texts: string[];
  kept: string;
  read: string;
  isApart: boolean;
}

const seenIn = async (play: Play, tab: string): Promise<Seen> => {
  const { people } = play.doc;
  if (play.tabs.length > 1) {
    people.forEach((person) => { openTab(person, tab); });
    await play.doc.rest();
  }
  return {
    texts: people.map(textOf),
    kept: await storedIn(play, tab),
    read: await readByAgent(play.doc, tab),
    isApart: new Set(people.map((person) => pageOf(person).join("\n"))).size > 1,
  };
};

/** What is wrong in the end in all of the tabs together: a letter is in one of them, once. */
export const faultsOf = async (play: Play): Promise<Faults> => {
  const { people, reported } = play.doc;
  const seen: Seen[] = [];
  await inTurn([...play.tabs], async (tab) => { seen.push(await seenIn(play, tab)); });
  const [kept, read] = [seen.map((one) => one.kept).join(""), new Set(typedIn(seen.map((one) => one.read).join("\n")))];
  const texts = people.map((_person, at) => seen.map((one) => one.texts[at] ?? "").join(""));
  return {
    lost: texts.flatMap((text) => lostFrom(play, text)),
    doubled: [...texts, kept].flatMap(doubledIn),
    unread: typedIn(kept).filter((letter) => !read.has(letter)),
    apart: seen.some((one) => one.isApart),
    readOnly: people.filter(({ opened }) => !opened.view.editable).length,
    reported,
  };
};

/** The seeds of some plays, or as many from one on as `PLAYS=first:count` asks for. */
export const seedsOf = (usual: readonly number[]): readonly number[] => {
  const [first, count] = (process.env.PLAYS ?? "").split(":").map(Number);
  return first === undefined || count === undefined ? usual : Array.from({ length: count }, (_each, at) => first + at);
};
