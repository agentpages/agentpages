import { blocksOf, docOf, schema } from "@agentpages/doc";
import type { Document } from "@agentpages/protocol";
import * as fc from "fast-check";
import { redo, undo } from "prosemirror-history";
import type { Node } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { asked, type Asked, before, edited } from "./support/doc.ts";
import { arrive, type LiveDoc, liveDoc, rest } from "./support/live-doc.ts";
import { inTurn } from "./support/store.ts";

/** A person, an agent and what must be left of what each of them wrote: one mark in the text for each time. */
interface Scene extends LiveDoc {
  count: number;
  /** The marks of the person's that nobody removed. */
  typed: Set<string>;
  /** The marks of the agent's that nobody removed, and that no one typed over, each with its block. */
  written: Map<string, string>;
}

const marksIn = (text: string, who: "p" | "a"): Set<string> => new Set(text.match(new RegExp(`${who}\\d+;`, "gu")));

const mark = (scene: Scene, who: "p" | "a"): string => {
  scene.count += 1;
  return `${who}${scene.count};`;
};

const textsIn = (doc: Node): Map<string, string> => new Map(blocksOf(doc).map(({ id, data: { parent, index, ...body } }) => [id, JSON.stringify(body)]));

const forget = (marks: { delete: (mark: string) => unknown }, gone: Iterable<string>): void => {
  for (const one of gone) marks.delete(one);
};

const less = (before: Set<string>, after: Set<string>): string[] => [...before].filter((one) => !after.has(one));

/** Notes what the person removed, brought back and typed over. */
const noteEdit = (scene: Scene, [was, now]: [Node, Node]): void => {
  const [old, next] = [was, now].map((doc) => [...textsIn(doc).values()].join()) as [string, string];
  forget(scene.typed, less(marksIn(old, "p"), marksIn(next, "p")));
  less(marksIn(next, "p"), marksIn(old, "p")).forEach((one) => scene.typed.add(one));
  forget(scene.written, less(marksIn(old, "a"), marksIn(next, "a")));
  const [texts, newTexts] = [textsIn(was), textsIn(now)];
  const changed = [...newTexts].filter(([id, text]) => texts.get(id) !== text).map(([id]) => id);
  forget(scene.written, [...scene.written].filter(([one, id]) => changed.includes(id) && !old.includes(one)).map(([one]) => one));
};

const storeText = (documents: Document[]): string => JSON.stringify(documents.map(({ data }) => data));

/** Commits as the agent, and notes what that removed. */
const commit = async (scene: Scene, ops: object[]): Promise<boolean> => {
  const old = await scene.read();
  const taken = await scene.write(ops);
  const now = await scene.read();
  forget(scene.typed, less(marksIn(storeText(old), "p"), marksIn(storeText(now), "p")));
  forget(scene.written, less(marksIn(storeText(old), "a"), marksIn(storeText(now), "a")));
  return taken;
};

const person = (scene: Scene, run: (scene: Scene) => void): void => {
  const was = scene.session.editor().doc;
  run(scene);
  noteEdit(scene, [was, scene.session.editor().doc]);
};

const type = (at: number) => (scene: Scene): void => {
  const { session } = scene;
  const { tr, doc } = session.editor();
  const block = at % doc.childCount;
  if (!doc.child(block).isTextblock) return;
  const pos = before(doc, block) + 1 + doc.child(block).content.size;
  tr.insert(pos, schema.text(mark(scene, "p")));
  session.dispatch(tr.setSelection(TextSelection.create(tr.doc, pos + 1)));
};

const edit = (what: Asked) => ({ session }: Scene): void => {
  const { tr, doc } = session.editor();
  edited(doc, what).steps.forEach((step) => tr.step(step));
  session.dispatch(tr);
};

const travel = (command: typeof undo) => ({ session }: Scene): void => {
  command(session.editor(), session.dispatch);
};

const on = (id: string, data: object): object => ({ op: "put", collection: "blocks", id, data });

const pick = <T>(from: readonly T[], at: number): T[] => from.slice(at % Math.max(1, from.length)).slice(0, 1);

const paragraph = (place: object, text: string): object => ({ parent: null, index: "a", ...place, kind: "paragraph", content: [{ text }] });

const INDEXES = ["a1", "a5", "b", "h", "n", "t"];

type Act = (scene: Scene, at: { documents: Document[]; one: number; other: number }) => Promise<unknown>;

const rewrite: Act = async (scene, { documents, one }) => {
  const [target] = pick(documents, one);
  if (target === undefined) return;
  const text = mark(scene, "a");
  const { parent, index } = target.data;
  const stored = textsIn(docOf(documents)).get(target.id);
  const shown = textsIn(scene.session.editor().doc).get(target.id);
  const taken = await commit(scene, [on(target.id, paragraph({ parent, index }, text))]);
  if (taken && (shown === undefined || shown === stored)) scene.written.set(text, target.id);
};

const add: Act = async (scene, { documents, one, other }) => {
  const text = mark(scene, "a");
  const id = `agent-${text.slice(0, -1)}`;
  const parent = pick([null, ...documents.map((document) => document.id)], one)[0] ?? null;
  if (await commit(scene, [on(id, paragraph({ parent, index: pick(INDEXES, other)[0] }, text))])) scene.written.set(text, id);
};

const move: Act = async (scene, { documents, one, other }) => {
  const [target] = pick(documents, one);
  if (target === undefined) return;
  const parent = pick([null, ...documents.map(({ id }) => id)], other)[0] ?? null;
  await commit(scene, [on(target.id, { ...target.data, parent, index: pick(INDEXES, other)[0] })]);
};

const remove: Act = async (scene, { documents, one }) => {
  await commit(scene, pick(documents, one).map(({ id }) => ({ op: "delete", collection: "blocks", id })));
};

const ACTS: Act[] = [rewrite, rewrite, add, add, move, remove];

const number = fc.nat({ max: 30 });

type Step = (scene: Scene) => unknown;

const agentStep = fc.record({ act: fc.nat({ max: ACTS.length - 1 }), one: number, other: number });

/** One thing that happens, shown as data so that a failure can be read. */
const happening = fc.oneof(
  { weight: 4, arbitrary: fc.record({ type: number }) },
  { weight: 4, arbitrary: fc.record({ edit: asked }) },
  { weight: 1, arbitrary: fc.record({ travel: fc.constantFrom("undo", "redo") }) },
  { weight: 4, arbitrary: fc.record({ agent: agentStep }) },
  { weight: 3, arbitrary: fc.record({ wait: fc.constantFrom(100, 300, 300, 1000, 31_000) }) },
  { weight: 3, arbitrary: fc.record({ arrive: fc.nat({ max: 6 }) }) },
  { weight: 1, arbitrary: fc.record({ way: fc.constantFrom("up" as const, "up" as const, "down" as const, "deaf" as const) }) },
);

const stepOf = (what: (typeof happening extends fc.Arbitrary<infer T> ? T : never)): Step => async (scene) => {
  if ("type" in what) person(scene, type(what.type));
  if ("edit" in what) person(scene, edit(what.edit));
  if ("travel" in what) person(scene, travel(what.travel === "undo" ? undo : redo));
  if ("agent" in what) await ACTS[what.agent.act]?.(scene, { ...what.agent, documents: await scene.read() });
  if ("wait" in what) scene.advance(what.wait);
  if ("arrive" in what) await arrive(what.arrive);
  if ("way" in what) scene.way.now = what.way;
};

const START = ["one", "two", "three", "four"].map((id, at) => on(id, paragraph({ parent: at === 2 ? "two" : null, index: `a${at + 1}` }, id)));

test("property", { timeout: 2000_000 }, async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(happening, { minLength: 10, maxLength: 60 }), async (steps) => {
      const scene: Scene = { ...(await liveDoc()), count: 0, typed: new Set(), written: new Map() };
      await inTurn(START.slice(0,3), (one) => scene.write([one]));
      await rest(scene);
      await inTurn(steps.map(stepOf), async (step) => step(scene));
      await rest(scene);
      const stored = await scene.read();
      const text = storeText(stored);

      expect(scene.reported).toStrictEqual([]);
      expect(blocksOf(scene.session.editor().doc)).toStrictEqual(blocksOf(docOf(stored)));
      expect([...scene.typed].filter((one) => !text.includes(one))).toStrictEqual([]);
      expect([...scene.written.keys()].filter((one) => !text.includes(one))).toStrictEqual([]);
    }),
    { numRuns: Number(process.env.RUNS ?? 50), seed: Number(process.env.SEED ?? 1), endOnFailure: process.env.SHRINK === undefined },
  );
});
