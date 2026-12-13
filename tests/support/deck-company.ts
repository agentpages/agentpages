import { sameYjs } from "./same-yjs.ts";
import { createDeckDocument, createSlideDocument, type LiveThings, type ThingOp } from "@agentpages/deck";
import { type DeckOp, FailureSchema, fromBase64, TOOL_SCHEMAS, toBase64, validate } from "@agentpages/protocol";
import * as Y from "yjs";
import { called } from "./app.ts";
import { type AgentDeck, elementOf, newDeck, orderIn, PILOT, slideOf } from "./deck-tools.ts";
import { updateOf } from "./deck-live.ts";
import { below, type Random, seeded } from "./random.ts";
import { inTurn, op, PAGE, resultOf, uuid } from "./store.ts";

const SLIDE_IDS = ["s1", "s2", "s3"];

/** Texts that everybody restyles, and nobody moves to another slide or takes away. */
const TEXTS: Record<string, readonly string[]> = { s1: ["a", "b"], s2: ["c", "d", "e", "f"], s3: ["h", "i"] };

/** A document that a person has open, with what they did and did not send yet. */
interface Copy {
  collection: string;
  id: string;
  of: LiveThings;
  yjs: Y.Doc;
  unsent: Uint8Array[];
}

/** An agent has a property of its own, so that nobody else sets what it set. */
interface Agent {
  name: string;
  property: string;
  /** The texts it added, by what they say, with the hash that each had when the agent read it. */
  own: Map<string, { id: string; hash: string }>;
}

export interface Company {
  deck: AgentDeck;
  random: Random;
  agents: Agent[];
  copies: Copy[];
  /** What each property of an element was last set to. */
  set: Map<string, { id: string; property: string; value: string }>;
  /** The groups that the person added. */
  groups: Set<string>;
  /** How many edits were refused because another came first. */
  late: number;
  /** How many moves left everything where it was. */
  still: number;
  /** Every other refusal, which there should not be. */
  refused: unknown[];
  count: number;
}

const oneOf = <T>(random: Random, values: readonly T[]): T => {
  const value = values[below(random, values.length)];
  if (value === undefined) throw new Error("There is nothing to choose from.");
  return value;
};

const next = (company: Company): number => {
  company.count += 1;
  return company.count;
};

/** Sends an edit. Resolves with what it made, or nothing when another edit came first or a move had nothing to do. */
const sending = async (company: Company, ...ops: DeckOp[]): Promise<string | undefined> => {
  const answer = await called(company.deck.server, ["deck_edit", { pageId: PAGE, opId: op(10_000 + next(company)), ops }]);
  const made = validate(TOOL_SCHEMAS.deck_edit.result, answer);
  if (made.ok) return made.value.text;
  const failed = validate(FailureSchema, answer);
  const code = failed.ok ? failed.value.code : undefined;
  if (code === "guard_mismatch") company.late += 1;
  else if (code === "no_change" && ops.every((one) => one.op === "move")) company.still += 1;
  else company.refused.push(answer);
  return undefined;
};

type Act = (company: Company, agent: Agent) => Promise<void>;

const hashIn = (text: string, id: string): string => new RegExp(`^@${id} ([0-9a-f]{8}) `, "mu").exec(text)?.[1] ?? "";

const adds: Act = async (company, { name, own }) => {
  const n = next(company);
  const [id, words] = [`${name}${String(n)}`, `${name} says ${String(n)}`];
  const text = await sending(company, { op: "insert", at: { slide: oneOf(company.random, SLIDE_IDS) }, side: oneOf(company.random, ["start", "end"]), content: { html: `<p id="${id}">${words}</p>` } });
  if (text !== undefined) own.set(words, { id, hash: hashIn(text, id) });
};

const restyles: Act = async (company, { property }) => {
  const id = oneOf(company.random, Object.values(TEXTS).flat());
  const value = `${String(20 + next(company))}px`;
  const text = await sending(company, { op: "set", target: { element: id }, style: { [property]: value } });
  if (text !== undefined) company.set.set(`${id} ${property}`, { id, property, value });
};

/** Moves a text of its own, which has a new id when it comes back to a slide that it was on. The answer says which. */
const moves: Act = async (company, { own }) => {
  if (own.size === 0) return;
  const [words, { id }] = oneOf(company.random, [...own]);
  const text = await sending(company, { op: "move", target: { element: id }, to: { element: oneOf(company.random, ["b", "d", "e"]) }, side: oneOf(company.random, ["before", "after"]) });
  const moved = new RegExp(`^@(\\S+) ([0-9a-f]{8}) p "${words}"$`, "mu").exec(text ?? "");
  if (moved !== null) own.set(words, { id: moved[1] ?? "", hash: moved[2] ?? "" });
};

const reorders: Act = async (company) => {
  await sending(company, { op: "move", target: { slide: oneOf(company.random, SLIDE_IDS) }, to: { deck: true }, side: oneOf(company.random, ["start", "end"]) });
};

/** Writes a whole slide anew from what it was some time ago, with one more text. Refused when anything on it changed since. */
const rewrites: Act = async (company, { name, own }) => {
  const id = oneOf(company.random, SLIDE_IDS);
  const n = next(company);
  const [added, words] = [`${name}${String(n)}`, `${name} says ${String(n)}`];
  const read = await company.deck.read({ kind: "slide", id });
  const html = read.slice(read.indexOf("<")).replace("</section>", `<p id="${added}">${words}</p></section>`);
  const text = await sending(company, { op: "replace", target: { slide: id }, ifHash: hashIn(read, id), content: { html } });
  if (text !== undefined) own.set(words, { id: added, hash: hashIn(text, added) });
};

/** Takes away a text of its own by the hash it has of it, or reads it again. */
const removes: Act = async (company, { own }) => {
  const [first] = own;
  if (first === undefined) return;
  const [words, { id, hash }] = first;
  const text = await sending(company, { op: "delete", target: { element: id }, ifHash: hash });
  if (text === undefined) own.set(words, { id, hash: await company.deck.hashOf({ element: id }) });
  else own.delete(words);
};

const ACTS: readonly Act[] = [adds, adds, adds, restyles, restyles, restyles, moves, moves, reorders, rewrites, rewrites, removes];

const opsOfPerson = (company: Company, { collection, id }: Copy): ThingOp[] => {
  const { random, set, groups } = company;
  if (collection === "deck") return [{ op: "move", root: "outline", ids: [oneOf(random, SLIDE_IDS)], at: { side: oneOf(random, ["start", "end"]) } }];
  const texts = TEXTS[id] ?? [];
  const [text, n] = [oneOf(random, texts), next(company)];
  const value = `${String(n)}px`;
  if (random() < 0.5) {
    set.set(`${text} letter-spacing`, { id: text, property: "letter-spacing", value });
    return [{ op: "set", root: "elements", id: text, set: { "letter-spacing": value } }];
  }
  groups.add(`cat${String(n)}`);
  return [{ op: "insert", root: "elements", things: [{ id: `cat${String(n)}`, kind: "group", set: { width: "10px", height: "10px" } }], at: { side: "before", of: text } }];
};

/** What the person does to their own copy, which nobody sees until it is sent. */
const personActs = (company: Company): void => {
  const copy = oneOf(company.random, company.copies);
  const ops = opsOfPerson(company, copy);
  copy.unsent.push(updateOf(copy.yjs, (yjs) => { copy.of.edit(yjs, { ops, random: company.random }); }));
};

/** Sends what the person did, in one commit over all that they have open, and brings them what others did. */
const syncs = async (company: Company): Promise<void> => {
  const { server } = company.deck;
  const ops = company.copies.filter(({ unsent }) => unsent.length > 0).map(({ collection, id, unsent }) => ({ op: "merge", collection, id, update: toBase64(Y.mergeUpdates(unsent)) }));
  for (const copy of company.copies) copy.unsent = [];
  const answer = ops.length === 0 ? undefined : await called(server, ["state_commit", { pageId: PAGE, scope: "page", opId: uuid(20_000 + next(company)), ops }]);
  if (answer !== undefined && !validate(TOOL_SCHEMAS.state_commit.result, answer).ok) company.refused.push(answer);
  await inTurn(company.copies, async ({ collection, id, yjs }) => { Y.applyUpdate(yjs, await stateOf(company.deck, { collection, id })); });
};

const stateOf = async ({ server }: AgentDeck, named: { collection: string; id: string }): Promise<Uint8Array> => {
  const result = await called(server, ["state_get", { pageId: PAGE, scope: "page", ...named }]);
  return fromBase64(resultOf(TOOL_SCHEMAS.state_get.result, { kind: "result", result }).state ?? "");
};

const copiesOf = (deck: AgentDeck): Promise<Copy[]> => {
  const of = { deck: createDeckDocument({ maxSlides: 500, maxStyles: 200 }), slides: createSlideDocument({ maxElements: 500 }) };
  const all = [{ collection: "deck", id: "main", of: of.deck }, ...SLIDE_IDS.map((id) => ({ collection: "slides", id, of: of.slides }))];
  return inTurn(all, async (one) => {
    const yjs = new Y.Doc();
    Y.applyUpdate(yjs, await stateOf(deck, one));
    return { ...one, yjs, unsent: [] };
  });
};

/** Two agents who edit a deck at the same moment, over and over, and a person who works on it offline and sends now and then. */
export const companyOf = async ([seed, turns]: [number, number]): Promise<Company> => {
  sameYjs(seed);
  const deck = await newDeck(PILOT);
  const agents = [["ann", "font-size"], ["ben", "line-height"]].map(([name = "", property = ""]): Agent => ({ name, property, own: new Map() }));
  const company: Company = { deck, random: seeded(seed), agents, copies: await copiesOf(deck), set: new Map(), groups: new Set(), late: 0, still: 0, refused: [], count: 0 };
  await inTurn(Array.from({ length: turns }), async () => {
    personActs(company);
    await Promise.all([...agents.map((agent) => oneOf(company.random, ACTS)(company, agent)), ...(company.random() < 0.3 ? [syncs(company)] : [])]);
  });
  await syncs(company);
  return company;
};

const idsAnywhere = (html: string): string[] => [...html.matchAll(/ id="([^"]+)"/gu)].map(([, id = ""]) => id);

/** What somebody did that the deck does not have, or has twice. */
export const lostIn = async ({ deck, agents, set, groups, refused, copies }: Company): Promise<unknown> => {
  const order = await orderIn(deck);
  const html = (await inTurn(order, (id) => slideOf(deck, id))).join("\n");
  const ids = idsAnywhere(html);
  const words = agents.flatMap(({ own }) => [...own.keys()]);
  const styles = await inTurn([...set.values()], async ({ id, property, value }) => ((await elementOf(deck, id)).includes(`${property}:${value}`) ? [] : [`${id} ${property} ${value}`]));
  const states = await inTurn(copies, async ({ collection, id, yjs }) => {
    const stored = new Y.Doc();
    Y.applyUpdate(stored, await stateOf(deck, { collection, id }));
    const roots = collection === "deck" ? ["outline"] : ["elements"];
    return roots.every((root) => JSON.stringify(sorted(stored, root)) === JSON.stringify(sorted(yjs, root))) ? [] : [id];
  });
  return {
    slides: order.toSorted(),
    doubled: ids.filter((id, at) => ids.indexOf(id) !== at),
    words: words.filter((one) => html.split(`>${one}</p>`).length !== 2),
    groups: [...groups].filter((id) => !ids.includes(id)),
    styles: styles.flat(),
    different: states.flat(),
    refused,
  };
};

const sorted = (yjs: Y.Doc, root: string): [string, unknown][] => [...yjs.getMap(root).entries()].toSorted(([one], [other]) => (one < other ? -1 : 1));
