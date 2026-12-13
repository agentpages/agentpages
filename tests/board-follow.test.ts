import { sameYjs } from "./support/same-yjs.ts";
import { type Board, type BoardChange, followBoard, lineEnds, readBoard } from "@agentpages/board";
import type { ThingOp } from "@agentpages/things";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { boardWith, doing, element, shapeAt } from "./support/board.ts";
import { opened } from "./support/deck-live.ts";
import { below, type Random, seeded } from "./support/random.ts";

const setting = (id: string, set: Record<string, unknown>): ThingOp => ({ op: "set", root: "elements", id, set });

/** What each change says when something is done, without the first, which is of all that is there. */
const toldBy = (yjs: Y.Doc, acts: ((yjs: Y.Doc) => void)[]): object[] => {
  const told: BoardChange[] = [];
  const stop = followBoard(yjs, (change) => { told.push(change); });
  acts.forEach((act) => { act(yjs); });
  stop();
  return told.slice(1).map(({ changed, gone, isRearranged }) => ({ changed: [...changed], gone: [...gone], isRearranged }));
};

const at = (id: string): object => ({ element: id });

/** Two shapes with a line between them, and a note. */
const plan = (): Y.Doc => opened(boardWith(shapeAt("a", [0, 0]), shapeAt("b", [300, 0]), element("l", "line", { from: at("a"), to: at("b") }), element("n", "sticky")));

test("[BOARD-19] whoever follows a board is told at once of all that is on it, and nothing after they stop", () => {
  const yjs = plan();
  const told: BoardChange[] = [];
  const stop = followBoard(yjs, (change) => { told.push(change); });
  stop();
  doing(yjs, setting("a", { fill: "red" }));

  expect(told).toHaveLength(1);
  expect(told[0]).toMatchObject({ changed: new Set(["a", "b", "l", "n"]), gone: new Set(), isRearranged: true });
});

const DELETE: ThingOp = { op: "delete", root: "elements", ids: ["b"], force: true };

test("[BOARD-19] [BOARD-12] a change names what was written to and the lines bound to it, and a line leaves and returns with its end", () => {
  const changes = toldBy(plan(), [
    (yjs) => { doing(yjs, setting("a", { at: [0, 90] })); },
    (yjs) => { doing(yjs, setting("n", { text: "Ship" })); },
    (yjs) => { doing(yjs, DELETE); },
    (yjs) => { yjs.getMap("elements").delete("b/gone"); },
  ]);

  expect(changes).toStrictEqual([
    { changed: ["a", "l"], gone: [], isRearranged: false },
    { changed: ["n"], gone: [], isRearranged: false },
    { changed: [], gone: ["b", "l"], isRearranged: true },
    { changed: ["b", "l"], gone: [], isRearranged: true },
  ]);
});

test("[BOARD-19] a change names the lines beside one that came, got other words or went, and no other line", () => {
  const second = { id: "k", kind: "line", set: { from: at("b"), to: at("a") } };
  const third = { id: "m", kind: "line", set: { from: at("n"), to: at("a") } };
  const changes = toldBy(plan(), [
    (yjs) => { doing(yjs, { op: "insert", root: "elements", things: [third], at: { side: "end" } }); },
    (yjs) => { doing(yjs, { op: "insert", root: "elements", things: [second], at: { side: "end" } }); },
    (yjs) => { doing(yjs, setting("k", { text: "back" })); },
    (yjs) => { doing(yjs, { op: "delete", root: "elements", ids: ["k"], force: true }); },
  ]);

  expect(changes).toStrictEqual([
    { changed: ["m"], gone: [], isRearranged: true },
    { changed: ["k", "l"], gone: [], isRearranged: true },
    { changed: ["k", "l"], gone: [], isRearranged: false },
    { changed: ["l"], gone: ["k"], isRearranged: true },
  ]);
});

test("[BOARD-9] what only stands elsewhere is not to be drawn anew, also in another group, and what is not there is no change", () => {
  const changes = toldBy(plan(), [
    (yjs) => { doing(yjs, { op: "move", root: "elements", ids: ["a"], at: { side: "end" } }); },
    (yjs) => { doing(yjs, { op: "insert", root: "elements", things: [{ id: "g", kind: "group" }], at: { side: "end" } }); },
    (yjs) => { doing(yjs, { op: "move", root: "elements", ids: ["a"], at: { side: "end", in: "g" } }); },
    (yjs) => { doing(yjs, { op: "move", root: "elements", ids: ["a"], at: { side: "after", of: "g" } }); },
    (yjs) => { yjs.getMap("elements").set("z/kind", "sticky"); },
  ]);

  expect(changes).toStrictEqual([
    { changed: [], gone: [], isRearranged: true },
    { changed: ["g"], gone: [], isRearranged: true },
    { changed: [], gone: [], isRearranged: true },
    { changed: [], gone: [], isRearranged: true },
  ]);
});

const IDS = Array.from({ length: 14 }, (_, index) => `e${String(index)}`);

const pick = <T>(random: Random, values: readonly T[]): T => values[below(random, values.length)] ?? values[0] ?? expect.unreachable();

/** What somebody may write by hand: also what stands in itself, in what is not there, or is no whole element. */
const entryOf = (random: Random): [string, unknown] => {
  const id = pick(random, IDS);
  const point = [below(random, 900), below(random, 900)];
  const end = (): object => (random() < 0.5 ? at(pick(random, IDS)) : { x: 1, y: 2 });
  return pick<[string, unknown]>(random, [
    [`${id}/kind`, pick(random, ["sticky", "sticky", "shape", "text", "line", "line", "line", "group", "group", "pen", "picture"])],
    [`${id}/place`, { order: pick(random, ["A", "V", "k"]) }],
    [`${id}/place`, { parent: pick(random, IDS), order: pick(random, ["A", "V"]) }],
    [`${id}/gone`, true],
    [`${id}/at`, point],
    [`${id}/from`, end()],
    [`${id}/to`, end()],
    [`${id}/points`, "0,0 5,5"],
    [`${id}/file`, "f1"],
  ]);
};

const writeSome = (yjs: Y.Doc, random: Random): void => {
  yjs.transact(() => {
    Array.from({ length: 1 + below(random, 16) }, () => entryOf(random)).forEach(([key, value]) => {
      if (key.endsWith("/gone") ? random() < 0.8 : random() < 0.1) yjs.getMap("elements").delete(key);
      else yjs.getMap("elements").set(key, value);
    });
  });
};

/** Two replicas of a board, of which the first undoes what it did and takes in what the other does. */
const steps = (random: Random): { yjs: Y.Doc; step: () => void } => {
  const [yjs, other] = [new Y.Doc(), new Y.Doc()];
  const undo = new Y.UndoManager(yjs.getMap("elements"), { captureTimeout: 0 });
  const acts = [
    (): void => { writeSome(yjs, random); },
    (): void => { writeSome(yjs, random); },
    (): void => { writeSome(other, random); },
    (): void => { Y.applyUpdate(yjs, Y.encodeStateAsUpdate(other)); },
    (): void => { undo.undo(); },
  ];
  return { yjs, step: () => { pick(random, acts)(); } };
};

const drawingOf = (board: Board, id: string): unknown => {
  const drawn = board.elements.get(id);
  return drawn?.kind === "line" ? [drawn, lineEnds(drawn, board)] : drawn;
};

const ORDERED = ({ elements, childrenOf, parentOf }: Pick<Board, "elements" | "childrenOf" | "parentOf">): unknown => [...elements.keys()].map((id) => [id, parentOf(id), childrenOf(id)]);

/** A view that draws only what it is told of. */
const viewOf = (yjs: Y.Doc): { drawn: Map<string, unknown>; seen: { order: unknown; board: Board } } => {
  const view = { drawn: new Map<string, unknown>(), seen: { order: ORDERED(readBoard(yjs)), board: readBoard(yjs) } };
  followBoard(yjs, ({ board, changed, gone, isRearranged }) => {
    gone.forEach((id) => { view.drawn.delete(id); });
    changed.forEach((id) => { view.drawn.set(id, drawingOf(board, id)); });
    view.seen = { order: isRearranged ? ORDERED(board) : view.seen.order, board };
  });
  return view;
};

const asIs = ({ elements, childrenOf, parentOf }: Board): unknown => ({ elements: [...elements], top: childrenOf(null), order: ORDERED({ elements, childrenOf, parentOf }) });

test.each([11, 23, 37, 59])("[BOARD-9] [BOARD-12] [BOARD-19] a board that is followed is always the one that is read anew, and a view that draws only what it is told of shows it (changes %i)", (seed) => {
  sameYjs(seed);
  const { yjs, step } = steps(seeded(seed));
  const view = viewOf(yjs);
  const lines: number[] = [];
  Array.from({ length: 300 }).forEach(() => {
    step();
    const fresh = readBoard(yjs);
    lines.push([...fresh.elements.values()].filter(({ kind }) => kind === "line").length);

    expect(asIs(view.seen.board)).toStrictEqual(asIs(fresh));
    expect(view.seen.order).toStrictEqual(ORDERED(fresh));
    expect(view.drawn).toStrictEqual(new Map([...fresh.elements.keys()].map((id) => [id, drawingOf(fresh, id)])));
  });

  expect(Math.max(...lines)).toBeGreaterThan(1);
  expect(new Set(lines).size).toBeGreaterThan(2);
});

/** A board of so many elements, of which every tenth is a line between two others. */
const large = (count: number): Y.Doc => {
  const yjs = new Y.Doc();
  const map = yjs.getMap("elements");
  yjs.transact(() => {
    Array.from({ length: count }, (_, index) => index).forEach((index) => {
      const entries = { kind: index % 10 === 9 ? "line" : "sticky", place: { order: `${String(1_000_000 + index)}V` }, at: [index * 7, index], text: "Some words", from: at(`e${String(index - 1)}`), to: at(`e${String(index - 2)}`) };
      Object.entries(entries).forEach(([name, value]) => { map.set(`e${String(index)}/${name}`, value); });
    });
  });
  return yjs;
};

/** The middle one of the times, in milliseconds, that a change takes, done to one element after another. */
const middleTime = (yjs: Y.Doc, change: (id: string) => Record<string, unknown>): number => {
  const times = Array.from({ length: 41 }, (_, index) => {
    const start = performance.now();
    yjs.transact(() => { Object.entries(change(String(index * 10))).forEach(([key, value]) => { yjs.getMap("elements").set(key, value); }); });
    return performance.now() - start;
  });
  return times.toSorted((one, other) => one - other)[20] ?? Infinity;
};

const ONE_CHANGE: [string, (id: string) => Record<string, unknown>][] = [
  ["comes", (id) => ({ [`n${id}/kind`]: "sticky", [`n${id}/place`]: { order: `2${id}V` } })],
  ["goes", (id) => ({ [`e${id}/gone`]: true })],
  ["is put elsewhere", (id) => ({ [`e${id}/place`]: { order: `1${id}V` } })],
  ["is moved", (id) => ({ [`e${id}/at`]: [1, 2] })],
];

test.each(ONE_CHANGE)("[BOARD-19] on a board of 2,000 elements a view knows within 4 ms that one %s", (_name, change) => {
  const yjs = large(2000);
  const counts: number[] = [];
  followBoard(yjs, ({ board }) => { counts.push(board.elements.size); });

  expect(middleTime(yjs, change)).toBeLessThan(4);
  expect(counts).toHaveLength(42);
  expect(counts[0]).toBe(2000);
});
