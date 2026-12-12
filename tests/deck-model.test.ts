import type { ThingOp, ThingTarget } from "@agentpages/deck";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { agentDoes, entriesOf, grouped, insertAt, merging, type Open, opened, personDoes, personPuts, readingOf, restoring, shape, shapeOf, slideWith, SLIDES, thing, updateOf } from "./support/deck-live.ts";
import { refusalOf } from "./support/prose-live.ts";
import { seeded } from "./support/random.ts";

const move = (ids: string[], at: ThingTarget): ThingOp => ({ op: "move", root: "elements", ids, at });

const drop = (...ids: string[]): ThingOp => ({ op: "delete", root: "elements", ids, force: true });

const set = (id: string, properties: Record<string, unknown>): ThingOp => ({ op: "set", root: "elements", id, set: properties });

/** Texts with an order each, as entries. */
const ordered = (orders: Record<string, string>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(orders).flatMap(([id, order]): [string, unknown][] => [[`${id}/kind`, "text"], [`${id}/place`, { order }]]));

test("[DECK-9] a thing is there when it has a kind and a place and is not gone, and its other entries stay without it", () => {
  const slide = slideWith(thing("a"));
  merging(slide, personPuts(slide, { "b/kind": "text", "b/color": "#112233", "c/place": { order: "Z" }, "e/kind": "text", "e/place": { order: "Z" }, "e/gone": true }));
  const before = shape(slide);
  merging(slide, personPuts(slide, { "b/place": { order: "Z" } }));

  expect([before, shape(slide)]).toStrictEqual(["a", "a b"]);
  expect(readingOf(slide).slide.elements[1]?.style).toStrictEqual({ color: "#112233" });
  expect(Object.keys(readingOf(slide).hashes)).toStrictEqual(["a", "b"]);
});

test("[DECK-10] things stand in the order of their order by code unit, and then of their id", () => {
  const slide = slideWith(thing("m"));
  merging(slide, personPuts(slide, ordered({ d: "a", c: "Z", b: "Z1", e: "a", f: "9", g: "aV" })));

  expect(shape(slide).replace("m ", "")).toBe("f c b d e g");
});

const PLACES: [ThingTarget, string][] = [
  [{ side: "start" }, "d a g(b c)"],
  [{ side: "end" }, "a g(b c) d"],
  [{ side: "before", of: "g" }, "a d g(b c)"],
  [{ side: "after", of: "g" }, "a g(b c) d"],
  [{ side: "after", of: "a" }, "a d g(b c)"],
  [{ side: "start", in: "g" }, "a g(d b c)"],
  [{ side: "end", in: "g" }, "a g(b c d)"],
  [{ side: "before", of: "c" }, "a g(b d c)"],
  [{ side: "after", of: "c" }, "a g(b c d)"],
];

test.each(PLACES)("[DECK-10] [DECK-11] a move to %j writes the place of what moves and nothing else", (at, after) => {
  const slide = grouped();
  const before = entriesOf(slide, "elements");
  merging(slide, personDoes(slide, move(["d"], at)));
  const now = entriesOf(slide, "elements");

  expect(shape(slide)).toBe(after);
  expect(Object.keys(now).filter((key) => JSON.stringify(now[key]) !== JSON.stringify(before[key]))).toStrictEqual(["d/place"]);
});

test("[DECK-10] several things move in the order they are named, and one that is named twice moves once", () => {
  const slide = grouped();
  agentDoes(slide, move(["d", "b", "a", "d"], { side: "start" }));

  expect(shape(slide)).toBe("d b a g(c)");
});

test("[DECK-10] there is always a place between two things, however often one is put there", () => {
  const slide = slideWith(thing("a"), thing("m"), thing("z"));
  const yjs = opened(slide);
  const random = seeded(5);
  const places: [string, ThingTarget][] = [["m", { side: "after", of: "a" }], ["z", { side: "before", of: "m" }], ["a", { side: "start" }], ["m", { side: "end" }], ["m", { side: "before", of: "z" }], ["z", { side: "end" }]];
  const rounds = Array.from({ length: 50 }, () =>
    places.map(([id, place]) => {
      SLIDES.edit(yjs, { ops: [move([id], place)], random });
      return shapeOf(SLIDES.read(yjs).slide.elements);
    }),
  );

  expect(rounds[0]).toStrictEqual(["a m z", "a z m", "a z m", "a z m", "a m z", "a m z"]);
  expect(new Set(rounds.map(String)).size).toBe(1);
});

test("[DECK-10] a thing that goes between two of one order stands between them, and the first of them stays", () => {
  const slide = slideWith(thing("a"));
  merging(slide, personPuts(slide, ordered({ p: "zz", q: "zz", r: "zz", s: "zzz" })));
  merging(slide, personDoes(slide, move(["a"], { side: "after", of: "p" })));
  const entries = entriesOf(slide, "elements");

  expect(shape(slide)).toBe("p a q r s");
  expect([entries["p/place"], entries["s/place"]]).toStrictEqual([{ order: "zz" }, { order: "zzz" }]);
});

test("[DECK-10] an order grows by a digit in many, not with each thing that is put last", () => {
  const slide = slideWith(...Array.from({ length: 20 }, (_each, at) => thing(`t${String(at)}`)));
  Array.from({ length: 20 }, (_each, at) => agentDoes(slide, move([`t${String(at)}`], { side: "end" })));
  const orders = Object.entries(entriesOf(slide, "elements")).filter(([key]) => key.endsWith("/place")).map(([, place]) => JSON.stringify(place).length - '{"order":""}'.length);

  expect(Math.max(...orders)).toBeLessThan(6);
  Array.from({ length: 100 }, () => agentDoes(slide, move(["t0"], { side: "end" })));
  expect(JSON.stringify(entriesOf(slide, "elements")["t0/place"]).length).toBeLessThan(6 + '{"order":""}'.length);
});

test("[DECK-10] people who put things in one place at once nearly always give them different orders", () => {
  const slide = slideWith(thing("a"), thing("z"));
  const random = seeded(9);
  const orders = Array.from({ length: 40 }, () => {
    const yjs = opened(slide);
    SLIDES.edit(yjs, { ops: [move(["z"], { side: "after", of: "a" })], random });
    return JSON.stringify(yjs.getMap("elements").get("z/place"));
  });

  expect(new Set(orders).size).toBeGreaterThan(36);
  expect(new Set(orders.map((order) => order.at(-3))).size).toBeGreaterThan(10);
});

test("[DECK-11] of two moves of one thing one stands, and what another person writes to it stays", () => {
  const slide = grouped();
  const moves = [move(["d"], { side: "start" }), move(["d"], { side: "end", in: "g" }), set("d", { color: "#112233", left: "4px" }), set("d", { top: "5px" })];
  merging(slide, ...moves.map((op) => personDoes(slide, op)));

  expect(["d a g(b c)", "a g(b c d)"]).toContain(shape(slide));
  expect(Object.keys(readingOf(slide).hashes)).toHaveLength(5);
  expect(entriesOf(slide, "elements")).toMatchObject({ "d/color": "#112233", "d/left": "4px", "d/top": "5px" });
});

/** A person who deletes the group `g`, and can take that back. */
const deleter = (slide: Open<unknown>): { deletion: Uint8Array; undone: () => Uint8Array } => {
  const yjs = opened(slide);
  const undo = new Y.UndoManager(yjs.getMap("elements"));
  return {
    deletion: updateOf(yjs, () => { SLIDES.edit(yjs, { ops: [drop("g")], random: seeded(1) }); }),
    undone: () => updateOf(yjs, () => { undo.undo(); }),
  };
};

test("[DECK-12] a delete takes what is in a thing too, and an undo of it brings all of that back", () => {
  const slide = grouped();
  const { deletion, undone } = deleter(slide);
  merging(slide, deletion);
  const gone = [shape(slide), entriesOf(slide, "elements")["b/gone"]];
  merging(slide, personDoes(slide, set("a", { color: "#112233" })), undone());

  expect([...gone, shape(slide)]).toStrictEqual(["a d", true, "a g(b c) d"]);
});

test("[DECK-13] what another person puts into a group that is deleted reads right after the group, and is in it again when the group is back", () => {
  const slide = grouped();
  const { deletion, undone } = deleter(slide);
  const addition = personDoes(slide, { op: "insert", root: "elements", things: [{ id: "n", kind: "text" }, { id: "o", kind: "text" }], at: { side: "start", in: "g" } });
  merging(slide, deletion, addition);
  const lifted = [shape(slide), entriesOf(slide, "elements")["n/place"]];
  merging(slide, undone());

  expect(lifted).toStrictEqual(["a n o d", expect.objectContaining({ parent: "g" })]);
  expect(shape(slide)).toBe("a g(n o b c) d");
});

test("[DECK-13] a thing in things that are gone stands after the outermost of them, and one in what holds nothing or never was stands by its own order", () => {
  const slide = slideWith(thing("a"), thing("g", { kind: "group", holds: [thing("h", { kind: "shape", holds: [thing("b")] })] }), thing("d"), thing("e"));
  merging(slide, personPuts(slide, { "g/gone": true, "h/gone": true }));
  const lifted = shape(slide);
  merging(slide, personPuts(slide, { "x/kind": "text", "x/place": { parent: "d", order: "V" }, "y/kind": "text", "y/place": { parent: "none", order: "1" } }));

  expect([lifted, shape(slide)]).toStrictEqual(["a b d e", "y a b d x e"]);
});

test("[DECK-13] a thing in things that are gone and stand in each other stands by its own order, and so does one in what is of no known kind", () => {
  const yjs = opened(slideWith(thing("b")));
  const put = (entries: Record<string, unknown>): void => { Object.entries(entries).forEach(([key, value]) => { yjs.getMap("elements").set(key, value); }); };
  put({ "x/kind": "group", "x/gone": true, "x/place": { parent: "y", order: "1" }, "y/kind": "group", "y/gone": true, "y/place": { parent: "x", order: "1" } });
  put({ "a/kind": "text", "a/place": { parent: "x", order: "zz" }, "n/kind": "hologram", "n/place": { order: "zzz" }, "m/kind": "text", "m/place": { parent: "n", order: "1" } });

  expect(shapeOf(SLIDES.read(yjs).slide.elements)).toBe("b a m");
  put({ "m/kind": 3 });
  expect(Object.keys(SLIDES.read(yjs).hashes)).toStrictEqual(["a", "b", "n"]);
});

test("[DECK-13] things can be put beside one that stands after what is gone", () => {
  const slide = grouped();
  merging(slide, personPuts(slide, { "g/gone": true }));
  agentDoes(slide, move(["a"], { side: "after", of: "b" }));
  agentDoes(slide, move(["d"], { side: "before", of: "b" }));

  expect(shape(slide)).toBe("d b a c");
});

const rings = (): ReturnType<typeof slideWith> => slideWith(...["p", "q", "r"].map((id) => thing(id, { kind: "group" })));

const at = (parent: string): object => ({ parent, order: "zz" });

const into = (id: string, parent: string): ThingOp => move([id], { side: "end", in: parent });

test("[DECK-14] two people who put two groups into each other have the one that came last put back, with a notice", () => {
  const slide = rings();
  const [first, second] = [personDoes(slide, into("p", "q")), personDoes(slide, into("q", "p"))];

  expect(merging(slide, first, second)).toStrictEqual([[], ["Two moves put things into each other, so these went back to where they were: q."]]);
  expect(shape(slide)).toBe("q(p) r");
});

test("[DECK-14] a ring of three moves is opened, and so are those that an update brings whole", () => {
  const [slide, whole] = [rings(), rings()];
  const moves = [into("p", "q"), into("q", "r"), into("r", "p")].map((op) => personDoes(slide, op));

  expect(merging(slide, ...moves).at(-1)).toStrictEqual([expect.stringContaining("were: r.")]);
  expect(shape(slide)).toBe("r(q(p))");
  expect(merging(whole, personPuts(whole, { "n/kind": "group", "o/kind": "group", "p/place": at("q"), "q/place": at("p"), "n/place": at("o"), "o/place": at("n") }))).toStrictEqual([
    [expect.stringMatching(/were: (?:n, o, p, q|p, q, n, o)\.$/u)],
  ]);
  expect(shape(whole)).toBe("p q r n o");
});

test("[DECK-14] what is in a ring and not of it stays in what it is in", () => {
  const slide = rings();
  merging(slide, personPuts(slide, { "a/kind": "text", "a/place": at("p"), "p/place": at("q"), "q/place": at("p") }));

  expect(shape(slide)).toBe("p(a) q r");
});

test("[DECK-14] a ring that is there before the Store mends it reads as if the first of it stood in nothing", () => {
  const yjs = opened(rings());
  yjs.getMap("elements").set("p/place", { parent: "q", order: "V" });
  yjs.getMap("elements").set("q/place", { parent: "p", order: "V" });

  expect(shapeOf(SLIDES.read(yjs).slide.elements)).toContain("p(q)");
});

test("[DECK-14] a ring that comes with a thing that was gone is opened, though nothing in it moved", () => {
  const slide = rings();
  merging(slide, personPuts(slide, { "q/gone": true, "q/place": { parent: "p", order: "V" } }), personPuts(slide, { "p/place": { parent: "q", order: "V" } }));
  const gone = shape(slide);
  const back = updateOf(opened(slide), (copy) => { copy.getMap("elements").delete("q/gone"); });

  expect(merging(slide, back)).toStrictEqual([[expect.stringContaining("were: p.")]]);
  expect([gone, shape(slide)].map((text) => text.replace(/ ?r ?/u, ""))).toStrictEqual(["p", "p(q)"]);
});

test("[DECK-15] a thing that is there keeps its kind, and one that is gone can be of another", () => {
  const slide = slideWith(thing("a"), thing("b", { set: { tag: "h1" } }));
  merging(slide, personDoes(slide, drop("b")), personPuts(slide, { "a/kind": "text" }), personPuts(slide, { "b/kind": "line", "b/gone": true }));
  merging(slide, updateOf(opened(slide), (yjs) => { yjs.getMap("elements").delete("b/gone"); }));

  expect(refusalOf(SLIDES.model.merge(slide, personPuts(slide, { "a/kind": "line" })))).toStrictEqual({ error: "InvalidParams", code: "id_taken", message: "a is a text, and stays one. Give the line an id of its own." });
  expect(readingOf(slide).slide.elements.map(({ kind, attributes }) => [kind, attributes])).toStrictEqual([["text", {}], ["line", {}]]);
});

test("[DECK-16] a restore leaves every entry as it was, and what another person writes meanwhile merges with it", () => {
  const slide = grouped();
  const entries = (): unknown[] => ["elements", "slide"].map((root) => entriesOf(slide, root));
  const before = entries();
  agentDoes(slide, drop("g"), set("a", { color: "#112233" }), insertAt("elements", thing("n")), { op: "set", root: "slide", set: { background: "#ffffff" } });
  const meanwhile = personDoes(slide, set("d", { left: "4px" }));
  const change = restoring(slide, 1);

  expect([entries(), change?.notices]).toStrictEqual([before, []]);
  expect(merging(slide, meanwhile)).toStrictEqual([[]]);
  expect(readingOf(slide).slide.elements.at(-1)?.style).toStrictEqual({ left: "4px" });
  expect(restoring(slide, slide.parts.length)).toBeNull();
});

test("[DECK-20] a hash is of what a thing has and holds, and not of its id, its place or the order it was written in", () => {
  const slide = grouped();
  const hashes = (): Record<string, string> => readingOf(slide).hashes;
  const { a, d, g } = hashes();
  agentDoes(slide, move(["a"], { side: "end" }), set("a", { top: "1px", left: "2px" }), set("d", { left: "2px", top: "1px" }));
  const moved = hashes();
  agentDoes(slide, set("b", { top: "1px" }));
  const changed = hashes();

  expect(a).toMatch(/^[0-9a-f]{8}$/u);
  expect([d, moved.a, moved.g]).toStrictEqual([a, moved.d, g]);
  expect([moved.a === a, changed.g === g]).toStrictEqual([false, false]);
});

test("[DECK-20] the hash of a slide is of its own properties and of all that is on it, in order", () => {
  const slide = slideWith(thing("a"), thing("g", { kind: "group", holds: [thing("b", { set: { top: "1px" } }), thing("c")] }));
  const hashes = [
    move(["c"], { side: "start", in: "g" }),
    { op: "set", root: "slide", set: { lang: "en" } },
    set("a", { top: "1px" }),
  ].map((op) => {
    const { hash } = readingOf(slide);
    agentDoes(slide, op);
    return hash;
  });

  expect(new Set([...hashes, readingOf(slide).hash]).size).toBe(4);
});
