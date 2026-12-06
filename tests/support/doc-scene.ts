import { blocksOf, docOf, schema, type Stored } from "@agentpages/doc";
import * as fc from "fast-check";
import type { Node } from "prosemirror-model";
import { type EditorState, TextSelection } from "prosemirror-state";
import { asked, type Asked, before, edited } from "./doc.ts";
import { arrive, type LiveDoc, liveDoc, rest, type Way } from "./live-doc.ts";
import { redone, undone } from "./doc-session.ts";
import { inTurn } from "./store.ts";

/**
 * A person and an agent who write the same page, and what must be left of it. Each of them puts a mark in the text
 * whenever they write: `p1;` is the person's, `a2;` the agent's. A mark is noted with the id of its block: `one p1;`.
 */
export interface Scene extends LiveDoc {
  marks: number;
  /** The marks the person typed that nobody removed. */
  typed: Set<string>;
  /** The marks of the person's that the agent removed. When undo shows one again, the person did not type it. */
  taken: Set<string>;
  /** The marks the agent wrote that nobody removed or typed over. */
  written: Set<string>;
  /** The ids of the blocks the agent deleted while everything was saved, and the person did not change since. */
  gone: Set<string>;
  /** The blocks in which the cursor moved by itself. */
  jumps: string[];
  saved: boolean;
  /** Whether the person is editing right now. */
  editing: boolean;
}

/** What each block of a document says, wherever it is. */
const textsIn = (doc: Node): Map<string, string> =>
  new Map(blocksOf(doc).map(({ id, data }) => [id, JSON.stringify({ ...data, parent: null, index: "" })]));

/** The marks in each block of a document, as `<id> <mark>`. */
const marksIn = (doc: Node, who: "p" | "a"): Set<string> =>
  new Set([...textsIn(doc)].flatMap(([id, text]) => (text.match(new RegExp(`${who}\\d+;`, "gu")) ?? []).map((mark) => `${id} ${mark}`)));

const blockOf = (mark: string): string | undefined => mark.split(" ")[0];

const lost = (was: Set<string>, now: Set<string>): string[] => [...was].filter((one) => !now.has(one));

const remember = (into: Set<string>, found: string[]): void => {
  found.forEach((one) => {
    into.add(one);
  });
};

const forget = (from: { delete: (one: string) => boolean }, gone: string[]): void => {
  gone.forEach((one) => {
    from.delete(one);
  });
};

const newMark = (scene: Scene, who: "p" | "a"): string => {
  scene.marks += 1;
  return `${who}${String(scene.marks)};`;
};

/** Notes what an edit of the person's removed, brought back and typed over. */
const noteEdit = (scene: Scene, [was, now]: [Node, Node]): void => {
  const [old, texts, oldMarks] = [textsIn(was), textsIn(now), marksIn(was, "a")];
  const changed = [...texts].filter(([id, text]) => old.get(id) !== text).map(([id]) => id);
  const unseen = [...scene.written].filter((mark) => changed.some((id) => id === blockOf(mark)) && !oldMarks.has(mark));
  forget(scene.typed, lost(marksIn(was, "p"), marksIn(now, "p")));
  remember(scene.typed, lost(marksIn(now, "p"), new Set([...marksIn(was, "p"), ...scene.taken])));
  forget(scene.written, [...lost(oldMarks, marksIn(now, "a")), ...unseen]);
  forget(scene.gone, changed);
};

const asPerson = (scene: Scene, edit: (scene: Scene) => void): void => {
  const was = scene.session.editor().doc;
  scene.editing = true;
  edit(scene);
  scene.editing = false;
  noteEdit(scene, [was, scene.session.editor().doc]);
};

const type = (scene: Scene, at: number): void => {
  const { tr, doc } = scene.session.editor();
  const block = at % doc.childCount;
  if (!doc.child(block).isTextblock) return;
  const end = before(doc, block) + 1 + doc.child(block).content.size;
  tr.insert(end, schema.text(newMark(scene, "p")));
  scene.session.dispatch(tr.setSelection(TextSelection.create(tr.doc, end + 1)));
};

const edit = ({ session }: Scene, what: Asked): void => {
  const { tr, doc } = session.editor();
  edited(doc, what).steps.forEach((step) => {
    tr.step(step);
  });
  session.dispatch(tr);
};

/** Commits as the agent, notes what that removed, and returns whether the Store took it. */
const commit = async (scene: Scene, ops: object[]): Promise<boolean> => {
  const old = docOf(await scene.read());
  const isTaken = await scene.write(ops);
  const now = docOf(await scene.read());
  const left = textsIn(now);
  remember(scene.taken, lost(marksIn(old, "p"), marksIn(now, "p")));
  forget(scene.typed, [...scene.taken]);
  forget(scene.written, lost(marksIn(old, "a"), marksIn(now, "a")));
  if (scene.saved) remember(scene.gone, [...textsIn(old).keys()].filter((id) => !left.has(id)));
  return isTaken;
};

const put = (id: string, data: object): object => ({ op: "put", collection: "blocks", id, data });

const paragraph = (place: { parent: unknown; index: unknown }, text: string): object => ({ ...place, kind: "paragraph", content: [{ text }] });

const pick = <T>(from: readonly T[], at: number): T | undefined => from[at % from.length];

interface Aim {
  scene: Scene;
  documents: Stored[];
  target: Stored;
  /** Where to put a block: under a block of the page, or under none. */
  place: { parent: string | null; index: string };
}

const rewrite = async ({ scene, documents, target: { id, data } }: Aim): Promise<void> => {
  const mark = newMark(scene, "a");
  const isClean = textsIn(scene.session.editor().doc).get(id) === textsIn(docOf(documents)).get(id);
  const isTaken = await commit(scene, [put(id, paragraph({ parent: data.parent, index: data.index }, mark))]);
  if (isTaken && isClean) scene.written.add(`${id} ${mark}`);
};

const add = async ({ scene, place }: Aim): Promise<void> => {
  const mark = newMark(scene, "a");
  const id = `agent-${mark.slice(0, -1)}`;
  if (await commit(scene, [put(id, paragraph(place, mark))])) scene.written.add(`${id} ${mark}`);
};

const move = ({ scene, target, place }: Aim): Promise<unknown> => commit(scene, [put(target.id, { ...target.data, ...place })]);

const remove = ({ scene, target }: Aim): Promise<unknown> => commit(scene, [{ op: "delete", collection: "blocks", id: target.id }]);

const ACTS = { rewrite, add, move, remove };

const INDEXES = ["a1", "a5", "b", "h", "n", "t"];

interface AgentAct {
  act: keyof typeof ACTS;
  block: number;
  place: number;
}

const asAgent = async (scene: Scene, { act, block, place }: AgentAct): Promise<void> => {
  const documents: Stored[] = await scene.read();
  const none: Stored = { id: "new", data: { parent: null, index: "a" } };
  const parent = pick([null, ...documents.map(({ id }) => id)], place) ?? null;
  await ACTS[act]({ scene, documents, target: pick(documents, block) ?? none, place: { parent, index: pick(INDEXES, place) ?? "" } });
};

/** One thing that happens in a scene. */
export type Happening =
  | { type: number }
  | { edit: Asked }
  | { history: "undo" | "redo" }
  | { agent: AgentAct }
  | { wait: number }
  | { arrive: number }
  | { way: Way };

const HISTORY = { undo: undone, redo: redone };

const number = fc.nat({ max: 30 });

const agent = fc.record({ act: fc.constantFrom("rewrite", "rewrite", "add", "add", "move", "remove"), block: number, place: number });

const way = fc.constantFrom<Way>("up", "up", "down", "deaf");

export const happenings: fc.Arbitrary<Happening[]> = fc.array(
  fc.oneof(
    { weight: 4, arbitrary: fc.record({ type: number }) },
    { weight: 4, arbitrary: fc.record({ edit: asked }) },
    { weight: 2, arbitrary: fc.record({ history: fc.constantFrom("undo", "redo") }) },
    { weight: 4, arbitrary: fc.record({ agent }) },
    { weight: 4, arbitrary: fc.record({ wait: fc.constantFrom(100, 300, 1000, 31_000) }) },
    { weight: 4, arbitrary: fc.record({ arrive: fc.nat({ max: 6 }) }) },
    { weight: 1, arbitrary: fc.record({ way }) },
  ),
  { minLength: 10, maxLength: 50, size: "max" },
);

const editOf = (scene: Scene, happening: Happening): void => {
  if ("type" in happening) type(scene, happening.type);
  if ("edit" in happening) edit(scene, happening.edit);
  if ("history" in happening) HISTORY[happening.history](scene);
};

const happen = async (scene: Scene, happening: Happening): Promise<void> => {
  asPerson(scene, () => {
    editOf(scene, happening);
  });
  if ("agent" in happening) await asAgent(scene, happening.agent);
  if ("wait" in happening) scene.advance(happening.wait);
  if ("arrive" in happening) await arrive(happening.arrive);
  if ("way" in happening) scene.way.now = happening.way;
};

interface Cursor {
  id: string;
  offset: number;
  text: string | undefined;
}

const cursorOf = ({ doc, selection: { $head } }: EditorState): Cursor => {
  const id = $head.depth === 0 ? "" : String($head.node(1).attrs.id);
  return { id, offset: $head.parentOffset, text: textsIn(doc).get(id) };
};

const watchEditor = (scene: Scene): void => {
  let was = cursorOf(scene.session.editor());
  scene.session.watch((editor, status) => {
    scene.saved = status.saved;
    const now = cursorOf(editor);
    const stayed = was.text !== undefined && textsIn(editor.doc).get(was.id) === was.text;
    if (stayed && !scene.editing && JSON.stringify(was) !== JSON.stringify(now)) scene.jumps.push(was.id);
    was = now;
  });
};

const START = [
  put("one", paragraph({ parent: null, index: "a1" }, "one")),
  put("two", paragraph({ parent: null, index: "a2" }, "two")),
  put("three", paragraph({ parent: "two", index: "a1" }, "three")),
];

/** A scene in which all of it happened, and then everything came to rest. */
export const played = async (all: Happening[]): Promise<Scene> => {
  const live = await liveDoc();
  const noted = { typed: new Set<string>(), taken: new Set<string>(), written: new Set<string>(), gone: new Set<string>() };
  const scene: Scene = { ...live, ...noted, marks: 0, jumps: [], editing: false, saved: false };
  watchEditor(scene);
  await scene.write(START);
  await rest(scene);
  await inTurn(all, (one) => happen(scene, one));
  await rest(scene);
  return scene;
};

/** What went wrong in a scene that came to rest. */
export const wrongs = async ({ typed, written, gone, jumps, session, reported, read }: Scene): Promise<Record<string, unknown>> => {
  const documents = await read();
  const doc = docOf(documents);
  return {
    differs: JSON.stringify(blocksOf(doc)) === JSON.stringify(blocksOf(session.editor().doc)) ? [] : [blocksOf(doc), blocksOf(session.editor().doc)],
    lostOfPerson: lost(typed, marksIn(doc, "p")),
    lostOfAgent: lost(written, marksIn(doc, "a")),
    undeleted: documents.map(({ id }) => id).filter((id) => gone.has(id)),
    jumps,
    reported,
  };
};

export const NOTHING_WRONG: Record<string, unknown> = { differs: [], lostOfPerson: [], lostOfAgent: [], undeleted: [], jumps: [], reported: [] };
