import { blocksOf, docOf, type DocStatus } from "@agentpages/doc";
import type { Node } from "prosemirror-model";
import { type EditorState, TextSelection } from "prosemirror-state";
import { happen, HAPPENINGS, putParagraph, type Stage, type Step } from "./doc-acts.ts";
import { redone, undone } from "./doc-session.ts";
import { type LiveDoc, liveDoc, type Logged, type Person, rest } from "./live-doc.ts";
import { inTurn } from "./store.ts";

/** What each block of a document is, and what it says wherever it is. */
const blocksIn = (doc: Node): Map<string, string> => new Map(blocksOf(doc).map(({ id, data }) => [id, JSON.stringify(data)]));

const saysOf = (data: object): string => JSON.stringify({ ...data, parent: null, index: "" });

const textsIn = (doc: Node): Map<string, string> => new Map(blocksOf(doc).map(({ id, data }) => [id, saysOf(data)]));

const marksIn = (text: string): string[] => [...(text.match(/[pa]\d+;/gu) ?? [])];

const textOf = (doc: Node): string => doc.children.map(({ textContent }) => textContent).join("\n");

const changedIn = (was: Map<string, string>, now: Map<string, string>): string[] =>
  [...new Set([...was.keys(), ...now.keys()])].filter((id) => was.get(id) !== now.get(id));

const addAll = (to: Set<string>, found: Iterable<string>): void => {
  for (const one of found) to.add(one);
};

const dropAll = (from: Set<string>, found: Iterable<string>): void => {
  for (const one of found) from.delete(one);
};

/** A person, and what may not happen to them. */
interface Watched {
  person: Person;
  last: EditorState;
  editing: boolean;
  status: DocStatus | undefined;
  /** The blocks that changed by themselves since the person last changed them. */
  foreign: Set<string>;
  /** The marks that others removed from the person's editor. */
  removed: Set<string>;
  /** The blocks in which the person wrote since everything was last saved. */
  dirty: Set<string>;
  /** The marks of others that the person's editor has shown. */
  seen: Set<string>;
}

interface Scene {
  live: LiveDoc;
  people: Map<Person, Watched>;
  /** Every mark a person typed. */
  typed: Set<string>;
  /** Every mark that an edit of a person's removed. */
  cleared: Set<string>;
  /** Whether a person ever copied a block. */
  copied: boolean;
  /** Whether so much time passed that a commit may have got no answer, or the log of commits no longer reached back. */
  lapsed: boolean;
  wrong: Set<string>;
}

/** Whether the cursor is no longer at its place in a block that says the same as before. */
const hasJumped = ({ selection }: EditorState, now: EditorState): boolean => {
  if (!(selection instanceof TextSelection)) return false;
  const block = selection.$head.node(1);
  const same = now.doc.children.find(({ attrs }) => attrs.id === block.attrs.id);
  if (block.attrs.id === "" || same?.content.eq(block.content) !== true) return false;
  const { $head } = now.selection;
  return $head.node(1).attrs.id !== block.attrs.id || $head.parentOffset !== selection.$head.parentOffset;
};

/** Notes what others did to the editor of a person. */
const noteOthers = (scene: Scene, { watched, now }: { watched: Watched; now: EditorState }): void => {
  const was = watched.last;
  if (hasJumped(was, now)) scene.wrong.add("the cursor jumped");
  addAll(watched.foreign, changedIn(textsIn(was.doc), textsIn(now.doc)));
  const marks = marksIn(textOf(now.doc));
  addAll(watched.removed, marksIn(textOf(was.doc)));
  dropAll(watched.removed, marks);
  addAll(watched.seen, marks);
};

const watch = (scene: Scene, person: Person): Watched => {
  const watched: Watched = { person, last: person.session.editor(), editing: false, status: undefined, foreign: new Set(), removed: new Set(), dirty: new Set(), seen: new Set() };
  person.session.watch((now, status) => {
    if (!watched.editing && now.doc !== watched.last.doc) noteOthers(scene, { watched, now });
    Object.assign(watched, { last: now, status });
    if (status.saved) watched.dirty.clear();
  });
  return watched;
};

const watchedOf = ({ people }: Scene, person: Person): Watched => {
  const watched = people.get(person);
  if (watched === undefined) throw new Error("Nobody watches this person.");
  return watched;
};

/** Lets a person do something, and notes what that removed. Returns their document before and after it. */
const asPerson = (scene: Scene, { person, act }: { person: Person; act: () => void }): [Node, Node] => {
  const watched = watchedOf(scene, person);
  const was = person.session.editor().doc;
  watched.editing = true;
  act();
  watched.editing = false;
  const now = person.session.editor().doc;
  const left = new Set(marksIn(textOf(now)));
  addAll(watched.dirty, changedIn(textsIn(was), textsIn(now)));
  addAll(scene.cleared, marksIn(textOf(was)).filter((mark) => !left.has(mark)));
  return [was, now];
};

const countsIn = (doc: Node): Map<string, number> => {
  const counts = new Map<string, number>();
  marksIn(textOf(doc)).forEach((mark) => { counts.set(mark, (counts.get(mark) ?? 0) + 1); });
  return counts;
};

const isAgents = (mark: string): boolean => mark.startsWith("a");

interface Travelled {
  watched: Watched;
  docs: [Node, Node];
  way: "undo" | "redo";
}

/** What undo or redo did that it may not. */
const checkTravel = (scene: Scene, { watched, docs: [was, now], way }: Travelled): void => {
  const [old, counts] = [countsIn(was), countsIn(now)];
  const found: [string, string[]][] = [
    ["changed what another wrote", changedIn(textsIn(was), textsIn(now)).filter((id) => watched.foreign.has(id))],
    ["brought back", [...counts.keys()].filter((mark) => !old.has(mark) && watched.removed.has(mark))],
    ["erased", way === "redo" || scene.copied ? [] : [...old.keys()].filter((mark) => isAgents(mark) && !counts.has(mark))],
    ["doubled", scene.copied ? [] : [...counts].filter(([mark, count]) => isAgents(mark) && count > Math.max(1, old.get(mark) ?? 0)).map(([mark]) => mark)],
  ];
  found.forEach(([what, which]) => { addAll(scene.wrong, which.map((one) => `${way} ${what}: ${one}`)); });
};

const HISTORY = { undo: undone, redo: redone };

const stageOf = (scene: Scene): Stage => {
  let marks = 0;
  return {
    live: scene.live,
    newMark: (who) => {
      marks += 1;
      const mark = `${who}${String(marks)};`;
      if (who === "p") scene.typed.add(mark);
      return mark;
    },
    edit: (person, change) => {
      const transaction = change(person.session.editor());
      if (transaction === undefined) return;
      transaction.setTime(scene.live.now());
      const [was, now] = asPerson(scene, { person, act: () => { person.session.dispatch(transaction); } });
      dropAll(watchedOf(scene, person).foreign, changedIn(blocksIn(was), blocksIn(now)));
    },
    travel: (person, way) => {
      const watched = watchedOf(scene, person);
      const docs = asPerson(scene, { person, act: () => { HISTORY[way](person); } });
      checkTravel(scene, { watched, docs, way });
      dropAll(watched.removed, marksIn(textOf(docs[1])));
    },
  };
};

/** Whether a person had unsaved text in a block when the Store took a commit: `<seq> <person> <id>`. */
type Dirty = Set<string>;

const noteDirty = (scene: Scene): Dirty => {
  const noted: Dirty = new Set();
  scene.live.heard.by = ({ commit }) => {
    scene.people.forEach(({ person, dirty }) => {
      dirty.forEach((id) => { noted.add(`${String(commit.seq)} ${String(person.key)} ${id}`); });
    });
  };
  return noted;
};

/** A block that is gone: what it said, who deleted it, and in which commit. */
interface Deleted {
  says: string | undefined;
  who: Logged["who"];
  seq: number;
}

/** The blocks that a person put back just as they were, though another deleted them and they had no unsaved text in them. */
const resurrected = (log: readonly Logged[], dirty: Dirty): string[] => {
  const [says, gone, found] = [new Map<string, string>(), new Map<string, Deleted>(), new Set<string>()];
  const back = ({ who, commit }: Logged, id: string): void => {
    const deleted: Deleted = gone.get(id) ?? { says: undefined, who, seq: 0 };
    const isDirty = [deleted.seq, commit.seq].some((one) => dirty.has(`${String(one)} ${String(who)} ${id}`));
    if (who !== "agent" && who !== deleted.who && deleted.says === says.get(id) && !isDirty) found.add(`resurrected: ${id}`);
    gone.delete(id);
  };
  log.forEach((logged) => {
    logged.commit.changes.forEach(({ id, document }) => {
      if (document === null) gone.set(id, { says: says.get(id), who: logged.who, seq: logged.commit.seq });
      else {
        says.set(id, saysOf(document.data));
        back(logged, id);
      }
    });
  });
  return [...found];
};

const inOrder = (log: readonly Logged[]): Logged[] => {
  const bySeq = new Map(log.map((logged) => [logged.commit.seq, logged]));
  return Array.from({ length: log.length }, (_, at) => bySeq.get(at + 1)).filter((logged) => logged !== undefined);
};

/** The marks of the agent's that a person's commit deleted along with another block, and that the person had not seen. */
const swept = (scene: Scene): string[] => {
  const texts = new Map<string, string>();
  return scene.live.log.flatMap(({ who, commit, asked }) => {
    const watched = scene.live.people.filter(({ key }) => key === who).map((person) => watchedOf(scene, person));
    const lost = commit.changes.filter(({ id, document }) => document === null && !asked.includes(id)).flatMap(({ id }) => marksIn(texts.get(id) ?? ""));
    commit.changes.forEach(({ id, document }) => { texts.set(id, JSON.stringify(document)); });
    return lost.filter((mark) => isAgents(mark) && watched.some(({ seen }) => !seen.has(mark)));
  });
};

const AT_REST = { saved: true, current: true, readOnly: false, refused: [] };

/** What is wrong with a scene that came to rest. */
const wrongAtRest = async (scene: Scene): Promise<string[]> => {
  const { live, people } = scene;
  const stored = JSON.stringify(blocksOf(docOf(await live.read())));
  const logged = new Set(marksIn(JSON.stringify(live.log)));
  const isAgentDeleting = live.log.some(({ who, commit }) => who === "agent" && commit.changes.some(({ document }) => document === null));
  const sweptAway = scene.lapsed || live.people.length > 1 || isAgentDeleting ? [] : swept(scene).filter((mark) => !stored.includes(mark) && !scene.cleared.has(mark));
  return [
    ...[...people.keys()].filter(({ session }) => JSON.stringify(blocksOf(session.editor().doc)) !== stored).map(({ key }) => `diverged: ${String(key)}`),
    ...[...people.values()].map(({ status }) => JSON.stringify(status, Object.keys(AT_REST))).filter((status) => status !== JSON.stringify(AT_REST)),
    ...[...scene.typed].filter((mark) => !logged.has(mark) && !scene.cleared.has(mark)).map((mark) => `lost: ${mark}`),
    ...sweptAway.map((mark) => `swept away: ${mark}`),
    ...live.reported.map(String),
  ];
};

const START = [putParagraph("one", [null, "a1"]), putParagraph("two", [null, "a2"]), putParagraph("three", ["two", "a1"])];

/** Numbers from 0 to 1 that a seed foretells (https://gist.github.com/tommyettinger/46a874533244883189143505d203312c). */
const numbersFrom = (seed: number): (() => number) => {
  let state = seed;
  return () => {
    state = Math.trunc(state + 0x6d_2b_79_f5);
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
};

export interface Play {
  seed: number;
  people: number;
  steps: readonly Step[];
}

/** What happens in the play that a seed foretells. */
export const stepsFrom = (seed: number, count: number): Step[] => {
  const next = numbersFrom(seed);
  const number = (): number => Math.floor(next() * 1000);
  return Array.from({ length: count }, () => [HAPPENINGS[Math.floor(next() * HAPPENINGS.length)] ?? "", number(), number(), number(), number()]);
};

/** Lets it all happen and come to rest. Returns everything that went wrong. */
export const wrongIn = async ({ seed, people, steps }: Play): Promise<string[]> => {
  const live = await liveDoc({ people, random: numbersFrom(seed) });
  const scene: Scene = { live, people: new Map(), typed: new Set(), cleared: new Set(), copied: steps.some(([act]) => act === "dup"), lapsed: steps.some(([act]) => act === "long" || act === "resync"), wrong: new Set() };
  live.people.forEach((person) => { scene.people.set(person, watch(scene, person)); });
  const dirty = noteDirty(scene);
  await live.write(START);
  await rest(live, 5);
  const stage = stageOf(scene);
  await inTurn([...steps], (step) => happen(stage, step));
  await rest(live, 80);
  const { length } = live.log;
  await rest(live, 20);
  if (live.log.length !== length) scene.wrong.add("still writing");
  addAll(scene.wrong, [...(await wrongAtRest(scene)), ...resurrected(inOrder(live.log), dirty)]);
  live.people.forEach(({ session }) => { session.close(); });
  return [...scene.wrong];
};
