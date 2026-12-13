import { passForYjs, sameYjs } from "./same-yjs.ts";
import { type ThingOp, type ThingTarget, type Undo, undoIn } from "@agentpages/things";
import { type Commit, fromBase64, LIVE_SCHEMAS, toBase64, TOOL_SCHEMAS } from "@agentpages/protocol";
import * as Y from "yjs";
import { type Reads, updateOf } from "./deck-live.ts";
import { below, type Random, seeded } from "./random.ts";
import { ADVERTISED, ALICE, call, callEach, committed, inTurn, op, PAGE, pageOfType, resultOf, uuid, world, type World } from "./store.ts";

/** What a play is about: a live document whose root `things` people change. */
export interface Stage<T> {
  of: Reads<T>;
  name: string;
  collection: string;
  roots: readonly string[];
  things: string;
  /** A kind that holds others, and one that does not. */
  kinds: { holder: string; leaf: string };
  /** The ids of all that is there, and of all that is shown, in order. */
  ids: (reading: T) => { there: string[]; shown: string[] };
  /** Sets something to a value that nobody set yet, if `n` is new. */
  restyle: (id: string, n: number) => ThingOp[];
  /** What an agent asks of the model to have some ops done. */
  asked: (ops: ThingOp[]) => unknown;
}

/** What the way from a person to the Store does. `deaf`: what they send arrives, and no answer comes back. `behind`: they read the whole document again. */
type Way = "up" | "down" | "deaf" | "behind";

interface Sending {
  opId: string;
  update: Uint8Array;
}

interface Person {
  name: string;
  yjs: Y.Doc;
  undo: Undo;
  way: Way;
  /** What is not known to have arrived. */
  unsent: Sending[];
  /** How many of the Store's changes they have. */
  seen: number;
}

/** What every entry was after each writer wrote it last. Nothing for one that they removed. */
type Last = Map<string, Map<string, string | undefined>>;

export interface Play<T> {
  stage: Stage<T>;
  target: World;
  random: Random;
  people: Person[];
  /** What the Store sent of every commit, in order. */
  log: Uint8Array[];
  /** The last commit in the log. */
  seq: number;
  /** The document as the log makes it. */
  stored: Y.Doc;
  last: Last;
  /** How many edits of the agent were made. */
  edits: number;
  /** What the Store refused, which it never should. */
  refused: unknown[];
  count: number;
}

const oneOf = <V>(random: Random, values: readonly V[]): V | undefined => values[below(random, values.length)];

const next = <T>(play: Play<T>): number => {
  play.count += 1;
  return play.count;
};

const entriesOf = <T>({ stage }: Play<T>, yjs: Y.Doc): Map<string, string> =>
  new Map(stage.roots.flatMap((root) => [...yjs.getMap(root).entries()].map(([key, value]): [string, string] => [`${root} ${key}`, JSON.stringify(value)])));

/** Notes what a writer made of every entry that they changed. */
const noting = <T>(play: Play<T>, [writer, yjs, act]: [string, Y.Doc, () => void]): void => {
  const before = entriesOf(play, yjs);
  act();
  const after = entriesOf(play, yjs);
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    const writers = play.last.get(key) ?? new Map<string, string | undefined>();
    if (before.get(key) !== after.get(key)) play.last.set(key, writers.set(writer, after.get(key)));
  }
};

/** What a person does to their copy, which then waits to be sent. */
const doing = <T>(play: Play<T>, [person, act]: [Person, () => void]): void => {
  const known = Y.encodeStateVector(person.yjs);
  const made: Uint8Array[] = [];
  const record = (update: Uint8Array): void => { made.push(update); };
  person.yjs.on("update", record);
  noting(play, [person.name, person.yjs, act]);
  person.yjs.off("update", record);
  if (made.length > 0 && known.length > 0) person.unsent.push({ opId: uuid(50_000 + next(play)), update: Y.mergeUpdates(made) });
};

const thereIn = <T>({ stage }: Play<T>, yjs: Y.Doc): string[] => stage.ids(stage.of.read(yjs)).there;

const placeAmong = ({ random }: { random: Random }, ids: readonly string[]): ThingTarget => {
  const of = oneOf(random, ids) ?? "none";
  const sides: ThingTarget[] = [{ side: "start" }, { side: "end" }, { side: "before", of }, { side: "after", of }, { side: "start", in: of }, { side: "end", in: of }, { side: "end", in: of }];
  return oneOf(random, sides) ?? { side: "end" };
};

/** What is there at the start, and may hold others. */
const HOLDERS = ["ann1", "ben1", "cat1"];

type Change = <T>(play: Play<T>, ids: readonly string[]) => ThingOp[];

const add: Change = (play, ids) => {
  const { things, kinds } = play.stage;
  return [{ op: "insert", root: things, things: [{ id: `t${String(next(play))}`, kind: play.random() < 0.4 ? kinds.holder : kinds.leaf }], at: placeAmong(play, ids) }];
};

const move: Change = (play, ids) => {
  const moved = [oneOf(play.random, ids) ?? "none", ...(play.random() < 0.3 ? [oneOf(play.random, ids) ?? "none"] : [])];
  return [{ op: "move", root: play.stage.things, ids: moved, at: placeAmong(play, ids) }];
};

/** Puts one of the things that hold others into another of them, which somebody else may do the other way round. */
const nest: Change = ({ random, stage }) => [{ op: "move", root: stage.things, ids: [oneOf(random, HOLDERS) ?? "none"], at: { side: "end", in: oneOf(random, HOLDERS) } }];

const restyle: Change = (play, ids) => play.stage.restyle(oneOf(play.random, ids) ?? "none", next(play));

const regroup: Change = (play, ids) => {
  const { things, kinds } = play.stage;
  const group = `t${String(next(play))}`;
  return [
    { op: "insert", root: things, things: [{ id: group, kind: kinds.holder }], at: placeAmong(play, ids) },
    { op: "move", root: things, ids: [oneOf(play.random, ids) ?? "none", oneOf(play.random, ids) ?? "none"], at: { side: "end", in: group } },
  ];
};

const remove: Change = (play, ids) => [{ op: "delete", root: play.stage.things, ids: [oneOf(play.random, ids) ?? "none"], force: true }];

const CHANGES: readonly Change[] = [add, add, add, move, move, move, nest, nest, restyle, restyle, restyle, regroup, regroup, remove];

/** One change of the document. A change that cannot be made, such as a move into itself, makes none. */
const changeIn = <T>(play: Play<T>, yjs: Y.Doc): ThingOp[] => (oneOf(play.random, CHANGES) ?? add)(play, thereIn(play, yjs));

const WAYS: readonly Way[] = ["up", "up", "up", "down", "deaf", "behind"];

type Act = <T>(play: Play<T>, person: Person) => void;

const edits: Act = (play, person) => {
  const ops = changeIn(play, person.yjs);
  doing(play, [person, () => { play.stage.of.edit(person.yjs, { ops, random: play.random }); }]);
};

const ACTS: readonly Act[] = [
  ...Array.from({ length: 9 }, () => edits),
  (play, person) => { doing(play, [person, () => { person.undo.undo(); }]); },
  (play, person) => { doing(play, [person, () => { person.undo.undo(); }]); },
  (play, person) => { doing(play, [person, () => { person.undo.redo(); }]); },
  ({ random }, person) => { person.way = oneOf(random, WAYS) ?? "up"; },
];

/** Takes a commit of the Store into the log, once however often it was sent. What it did beside what was sent is the Store's own. */
const logged = <T>(play: Play<T>, { commit, sent }: { commit: Commit; sent: Uint8Array | null }): void => {
  if (commit.seq <= play.seq) return;
  play.seq = commit.seq;
  if (sent !== null) Y.applyUpdate(play.stored, sent);
  noting(play, [sent === null ? "agent" : "Store", play.stored, () => {
    for (const { update = "" } of commit.changes) {
      play.log.push(fromBase64(update));
      Y.applyUpdate(play.stored, fromBase64(update));
    }
  }]);
};

const send = async <T>(play: Play<T>, { opId, update }: Sending): Promise<void> => {
  const { target, stage } = play;
  const merge = { op: "merge", collection: stage.collection, id: "main", update: toBase64(update) };
  const answer = await call(target, ["state_commit", { pageId: PAGE, scope: "page", opId, ops: [merge] }]);
  if (answer.kind === "result") logged(play, { commit: resultOf(TOOL_SCHEMAS.state_commit.result, answer).commit, sent: update });
  else play.refused.push(answer);
};

const stateIn = async <T>({ target, stage }: Play<T>): Promise<Uint8Array | null> => {
  const { state } = resultOf(TOOL_SCHEMAS.state_get.result, await call(target, ["state_get", { pageId: PAGE, scope: "page", collection: stage.collection, id: "main" }]));
  return state === undefined ? null : fromBase64(state);
};

/** Sends what a person has not sent, and brings them some of what is new, as their way lets it. */
const sync = async <T>(play: Play<T>, person: Person): Promise<void> => {
  if (person.way === "down") return;
  await inTurn(person.way === "deaf" ? person.unsent.slice(0, 2) : person.unsent, (sending) => send(play, sending));
  if (person.way === "deaf") return;
  person.unsent = [];
  const state = person.way === "behind" ? await stateIn(play) : null;
  const seen = state === null ? person.seen + below(play.random, play.log.length - person.seen + 1) : play.log.length;
  for (const update of state === null ? play.log.slice(person.seen, seen) : [state]) Y.applyUpdate(person.yjs, update, "the Store");
  person.seen = seen;
};

const actAsAgent = async <T>(play: Play<T>): Promise<void> => {
  const { target, stage } = play;
  const input = { opId: op(50_000 + next(play)), pageId: PAGE, collection: stage.collection, id: "main", edit: stage.asked(changeIn(play, play.stored)) };
  const answer = await target.edit({ input, principal: ALICE });
  if (answer.kind !== "result") return;
  play.edits += 1;
  logged(play, { commit: resultOf(LIVE_SCHEMAS.edit.result, answer).commit, sent: null });
};

const restore = async <T>(play: Play<T>): Promise<void> => {
  const revisions = play.log.length;
  const back = { op: "restore", collection: play.stage.collection, id: "main", revision: 1 + below(play.random, revisions), ifRevision: revisions };
  const answer = await call(play.target, committed(50_000 + next(play), [back]));
  if (answer.kind === "result") logged(play, { commit: resultOf(TOOL_SCHEMAS.state_commit.result, answer).commit, sent: null });
  else play.refused.push(answer);
};

const turn = async <T>(play: Play<T>): Promise<void> => {
  const { random, people } = play;
  const chance = random();
  const person = oneOf(random, people);
  if (chance < 0.06) await actAsAgent(play);
  else if (chance < 0.08) await restore(play);
  else if (person !== undefined) oneOf(random, ACTS)?.(play, person);
  passForYjs(below(random, 900));
  const other = oneOf(random, people);
  if (other !== undefined && random() < 0.5) await sync(play, other);
};

const joined = <T>({ things, roots }: Stage<T>, [name, state]: [string, Uint8Array | undefined]): Person => {
  const yjs = new Y.Doc();
  if (state !== undefined) Y.applyUpdate(yjs, state);
  return { name, yjs, undo: undoIn(yjs, [...new Set([...roots, things])]), way: "up", unsent: [], seen: state === undefined ? 0 : 1 };
};

const opening = async <T>(stage: Stage<T>, random: Random): Promise<Play<T>> => {
  const capability = { ...ADVERTISED, limits: { ...ADVERTISED.limits, maxSchemaBytes: 1000 }, state: { maxDocumentBytes: 1024, maxOpsPerCommit: 10, liveChanges: true, maxUpdateBytes: 1_000_000, maxLiveBytes: 10_000_000, models: [stage.name] } };
  const target = world({ ports: { models: new Map([[stage.name, stage.of.model]]) }, config: { capability } });
  await callEach(target, pageOfType({ [stage.collection]: { live: stage.name } }));
  const play: Play<T> = { stage, target, random, people: [], log: [], seq: 0, stored: new Y.Doc(), last: new Map(), edits: 0, refused: [], count: 0 };
  const first = HOLDERS.map((id) => ({ id, kind: stage.kinds.holder }));
  const made = updateOf(new Y.Doc(), (yjs) => { stage.of.edit(yjs, { ops: [{ op: "insert", root: stage.things, things: first, at: { side: "end" } }], random }); });
  await send(play, { opId: uuid(49_999), update: made });
  play.people.push(...["ann", "ben", "cat"].map((name) => joined(stage, [name, play.log[0]])));
  return play;
};

/** Three people and an agent who change one document over a bad network, until everyone has all of it. */
export const playOf = async <T>(stage: Stage<T>, [seed, turns]: [number, number]): Promise<Play<T>> => {
  sameYjs(seed);
  const play = await opening(stage, seeded(seed));
  await inTurn(Array.from({ length: turns }), () => turn(play));
  play.people.forEach((person) => { person.way = "up"; });
  await inTurn(play.people, (person) => sync(play, person));
  play.people.forEach((person) => { person.way = "behind"; });
  await inTurn(play.people, (person) => sync(play, person));
  return play;
};

/** The entries that are not what any of their writers made of them last: what someone did was lost. */
const lostIn = <T>(play: Play<T>): string[] => {
  const now = entriesOf(play, play.stored);
  return [...play.last].filter(([key, writers]) => ![...writers.values()].includes(now.get(key))).map(([key]) => key);
};

/** The things that stand in what they hold, as the Store has them. */
const ringsIn = <T>({ stage, stored }: Play<T>): string[] => {
  const place = (id: string): unknown => stored.getMap(stage.things).get(`${id}/place`);
  const parentOf = (id: string): string | undefined => {
    const held = place(id);
    return typeof held === "object" && held !== null && "parent" in held ? String(held.parent) : undefined;
  };
  const there = new Set(stage.ids(stage.of.read(stored)).there);
  return [...there].filter((start) => {
    const passed = new Set<string>();
    let at = parentOf(start);
    while (at !== undefined && there.has(at) && !passed.has(at)) {
      passed.add(at);
      at = parentOf(at);
    }
    return at !== undefined && passed.has(at);
  });
};

/** What went wrong in a play. */
export const wrongIn = async <T>(play: Play<T>): Promise<unknown> => {
  const { stage, people, stored, refused } = play;
  const fresh = new Y.Doc();
  Y.applyUpdate(fresh, (await stateIn(play)) ?? Y.encodeStateAsUpdate(new Y.Doc()));
  const reading = JSON.stringify(stage.of.read(stored));
  const { there, shown } = stage.ids(stage.of.read(stored));
  return {
    different: [...people.map(({ name, yjs }) => ({ name, yjs })), { name: "Store", yjs: fresh }].filter(({ yjs }) => JSON.stringify(stage.of.read(yjs)) !== reading).map(({ name }) => name),
    doubled: shown.filter((id, at) => shown.indexOf(id) !== at),
    hidden: there.filter((id) => !shown.includes(id)),
    lost: lostIn(play),
    rings: ringsIn(play),
    refused,
  };
};

/** What is wrong in a play in which nothing is. */
export const NOTHING: object = { different: [], doubled: [], hidden: [], lost: [], rings: [], refused: [] };
