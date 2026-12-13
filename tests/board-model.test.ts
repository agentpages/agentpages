import { type BoardChange, createBoardDocument, followBoard, propertiesOf, propertyFault, readBoard, readElement, UNWRITTEN } from "@agentpages/board";
import type { BoardKind } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { boardWith, boxOn, element, elementOn, idsOn, setOn, shapeAt, STATED } from "./support/board.ts";
import { entriesOf, invalid, merging, opened, personDoes, personPuts, readingOf, saying } from "./support/deck-live.ts";
import { refusalOf } from "./support/prose-live.ts";
import { seeded } from "./support/random.ts";

const line = (id: string, [from, to]: [object, object]): object => element(id, "line", { from, to });

const at = (id: string): object => ({ element: id });

const steps = (count: number): string => Array.from({ length: count }, () => "1,-1").join(" ");

/** Values that each property may be, and others that it may not. */
const VALUES: Record<string, { right: unknown[]; wrong: unknown[] }> = {
  at: { right: [[0, 0], [-1_000_000, 1_000_000]], wrong: [[0.5, 0], [0, 1_000_001], [-1_000_001, 0], [0], [0, 0, 0], { x: 0, y: 0 }, "0,0"] },
  size: { right: [[1, 1], [20_000, 20_000]], wrong: [[0, 1], [1, 20_001], [1.5, 1], [1], null] },
  shape: { right: ["rect", "ellipse", "diamond"], wrong: ["star", 1] },
  fill: { right: ["none", "yellow"], wrong: ["#ffff00", "white"] },
  color: { right: ["black", "gray", "red", "orange", "yellow", "green", "teal", "blue", "purple", "pink"], wrong: ["none", "Black"] },
  "stroke-width": { right: ["thin", "medium", "thick"], wrong: [2, "2px"] },
  "stroke-style": { right: ["solid", "dashed", "dotted"], wrong: ["double"] },
  text: { right: ["", "two\nlines", "\u{1F600}".repeat(4000)], wrong: ["a".repeat(4001), 1, null] },
  "text-size": { right: ["s", "m", "l", "xl"], wrong: ["xs", 20] },
  "text-align": { right: ["left", "center", "right"], wrong: ["justify"] },
  from: { right: [{ element: "a" }, { x: -5, y: 1_000_000 }], wrong: [{ element: "a b" }, { element: 3 }, { element: "a", side: "left" }, { x: 1 }, { x: 0.5, y: 0 }, { x: 0, y: 0, z: 0 }, {}, "a", null] },
  to: { right: [{ element: "a" }, { x: 0, y: 0 }], wrong: [{ x: 1_000_001, y: 0 }, [0, 0]] },
  head: { right: ["none", "end", "both"], wrong: ["start", true] },
  points: { right: ["0,0", "0,0 4,-2 3,1", steps(2000)], wrong: ["", "0,0 ", "1", "1,2,3", "1.5,0", "01,0", "-0,0", "0,0  1,1", steps(2001)] },
  file: { right: ["f1"], wrong: ["", "a/b"] },
  alt: { right: ["", "A cat"], wrong: ["a".repeat(1025)] },
};

const NONE = { right: [], wrong: [] };

const codesOf = ([kind, name, among]: [BoardKind, string, "right" | "wrong"]): (string | null)[] => (VALUES[name] ?? NONE)[among].map((value) => propertyFault(kind, [name, value])?.code ?? null);

test.each(STATED)("[BOARD-11] [BOARD-10] [BOARD-13] [BOARD-14] [BOARD-16] a %s has the properties of its kind, each with the values it may be", (kind, stated) => {
  const own = [...stated.keys()];
  const others = Object.keys(VALUES).filter((name) => !own.includes(name));
  const [right, wrong, unknown] = [own.flatMap((name) => codesOf([kind, name, "right"])), own.flatMap((name) => codesOf([kind, name, "wrong"])), others.flatMap((name) => codesOf([kind, name, "right"]))];

  expect(propertiesOf(kind)).toStrictEqual(own);
  expect(Object.keys(VALUES)).toStrictEqual(expect.arrayContaining(own));
  expect(right).toStrictEqual(right.map(() => null));
  expect(wrong).toStrictEqual(wrong.map(() => "attribute_value"));
  expect(unknown).toStrictEqual(unknown.map(() => "attribute_unknown"));
});

test("[BOARD-11] a merge that brings what no board holds is refused, with what there may be", () => {
  const board = boardWith(element("a", "sticky"));
  const refused = (written: Record<string, unknown>): unknown => refusalOf(board.of.model.merge(board, personPuts(board, written)));

  expect([refused({ "b/kind": "frame" }), refused({ "a/color": "red" }), refused({ "a/fill": "#fff" }), refused({ "a/at": [0.5, 0] })]).toStrictEqual([
    invalid("attribute_value", 'elements b: kind is "frame", and takes sticky, text, shape, line, pen, picture, group.'),
    invalid("attribute_unknown", "elements a: There is no color here. There are: at, size, fill, text, text-size, text-align."),
    invalid("attribute_value", saying(/^elements a: fill is "#fff", and takes none, black, /u)),
    invalid("attribute_value", "elements a: at is [0.5,0], and takes two numbers such as [120,-80], each a whole number from -1000000 to 1000000."),
  ]);
});

test("[BOARD-11] refusals of an end and of a stroke show what either may be", () => {
  expect(propertyFault("line", ["to", 3])?.allowed).toBe('an element such as {"element":"k3f9a"}, or a point such as {"x":640,"y":-320}, each a whole number from -1000000 to 1000000');
  expect(propertyFault("pen", ["points", 3])?.allowed).toBe("1 to 2000 steps of whole numbers such as 0,0 4,-2 3,1");
  expect(propertyFault("sticky", ["text", 3])?.allowed).toBe("at most 4000 characters");
  expect(propertyFault("picture", ["file", 3])?.allowed).toBe("the id of a file of the page");
  expect(propertyFault("picture", ["alt", 3])?.allowed).toBe("at most 1024 characters that say what it shows");
});

/** What has to be written of an element for it to be there. */
const NEEDED = Object.entries({ line: ["from", "to"], pen: ["points"], picture: ["file"] });

test("[BOARD-26] an element is what the spec says wherever nothing is written", () => {
  const needed = NEEDED.flatMap(([kind, names]) => names.map((name) => `${kind}/${name}`));
  const stated = STATED.flatMap(([kind, values]) => [...values].map(([name, value]): [string, unknown] => [`${kind}/${name}`, value]));
  const unwritten = Object.entries(UNWRITTEN).flatMap(([kind, values]) => Object.entries(values).map(([name, value]): [string, unknown] => [`${kind}/${name}`, value]));

  expect(new Map(unwritten)).toStrictEqual(new Map(stated.filter(([name]) => !needed.includes(name))));
  expect(stated.filter(([, value]) => value === undefined).map(([name]) => name)).toStrictEqual(needed);
});

test("[BOARD-26] what is written of an element stands over what it is without", () => {
  const board = boardWith(element("s", "sticky"), element("t", "text"), element("h", "shape", { shape: "diamond", text: "Ship?" }), element("g", "group"));
  const { elements } = readingOf(board);

  expect([...elements.values()]).toStrictEqual([
    { id: "s", kind: "sticky", ...UNWRITTEN.sticky },
    { id: "t", kind: "text", ...UNWRITTEN.text },
    { id: "h", kind: "shape", ...UNWRITTEN.shape, shape: "diamond", text: "Ship?" },
    { id: "g", kind: "group" },
  ]);
});

test("[BOARD-26] a line without an end, a stroke without points and a picture without a file are not there until they have them", () => {
  const board = boardWith(element("l", "line", { from: { x: 0, y: 0 } }), element("m", "line", { to: { x: 0, y: 0 } }), element("p", "pen"), element("i", "picture"));
  const before = [idsOn(board), elementOn(board, "l"), elementOn(board, "p"), elementOn(board, "i")];
  setOn(board, { l: { to: { x: 9, y: 9 }, head: "end" } });
  setOn(board, { m: { from: { x: 9, y: 9 } } });
  setOn(board, { p: { points: "0,0" } });
  setOn(board, { i: { file: "f1" } });

  expect(before).toStrictEqual([[], undefined, undefined, undefined]);
  expect([...readingOf(board).elements.values()]).toStrictEqual([
    { id: "l", kind: "line", ...UNWRITTEN.line, head: "end", from: { x: 0, y: 0 }, to: { x: 9, y: 9 } },
    { id: "m", kind: "line", ...UNWRITTEN.line, from: { x: 9, y: 9 }, to: { x: 0, y: 0 } },
    { id: "p", kind: "pen", ...UNWRITTEN.pen, points: "0,0" },
    { id: "i", kind: "picture", ...UNWRITTEN.picture, file: "f1" },
  ]);
});

test("[BOARD-9] elements read in the order they are painted, a group before what it holds, and only a group holds any", () => {
  const board = boardWith(element("a", "sticky"), element("g", "group", { holds: [element("b", "text"), element("h", "group", { holds: [element("c", "shape")] })] }), element("d", "sticky"));
  const { childrenOf, parentOf } = readingOf(board);
  const into = refusalOf(board.of.edit(opened(board), { ops: [{ op: "move", root: "elements", ids: ["d"], at: { side: "end", in: "a" } }], random: seeded(1) }));

  expect(idsOn(board)).toStrictEqual(["a", "g", "b", "h", "c", "d"]);
  expect([null, "g", "h", "a"].map(childrenOf)).toStrictEqual([["a", "g", "d"], ["b", "h"], ["c"], []]);
  expect(["a", "b", "c", "none"].map(parentOf)).toStrictEqual([null, "g", "h", null]);
  expect(into).toStrictEqual(invalid("parent_unfit", "a is a sticky and holds no sticky. A sticky stands in none or in: group."));
});

const bound = (): ReturnType<typeof boardWith> => boardWith(shapeAt("a", [0, 0]), shapeAt("b", [300, 0]), line("l", [at("a"), at("b")]));

test("[BOARD-12] [BOARD-19] a line follows what it is bound to, and leaves and comes back with it", () => {
  const board = bound();
  const [first, undone] = [boxOn(board, "l"), personPuts(board, { "b/gone": true })];
  setOn(board, { b: { at: [500, 0] } });
  const followed = boxOn(board, "l");
  merging(board, undone);
  const without = [idsOn(board), readingOf(board).childrenOf(null)];
  merging(board, personDoes(board, { op: "insert", root: "elements", things: [{ id: "c", kind: "sticky" }], at: { side: "end" } }));
  setOn(board, { l: { to: at("c") } });

  expect([first, followed]).toStrictEqual([{ x: 104, y: 30, w: 192, h: 0 }, { x: 104, y: 30, w: 392, h: 0 }]);
  expect(without).toStrictEqual([["a"], ["a"]]);
  expect(idsOn(board)).toStrictEqual(["a", "l", "c"]);
});

test("[BOARD-12] a line to what is no element, or holds no end, or to one element twice, is not there", () => {
  const ends: [object, object][] = [[at("a"), at("none")], [at("g"), at("a")], [at("a"), at("l")], [at("a"), at("p")], [at("a"), at("a")]];
  const board = boardWith(shapeAt("a", [0, 0]), element("g", "group"), element("p", "pen", { points: "0,0" }), line("l", [at("a"), { x: 500, y: 0 }]), ...ends.map((each, index) => line(`l${String(index)}`, each)));

  expect(idsOn(board)).toStrictEqual(["a", "g", "p", "l"]);
});

test("[BOARD-10] of a move and a resize at once both stand, and of two moves one stands whole", () => {
  const board = boardWith(shapeAt("a", [0, 0]));
  merging(board, personPuts(board, { "a/at": [10, 20] }), personPuts(board, { "a/size": [300, 200] }));
  const both = boxOn(board, "a");
  const updates = [personPuts(board, { "a/at": [1, 2] }), personPuts(board, { "a/at": [3, 4] })];
  merging(board, ...updates);

  expect(both).toStrictEqual({ x: 10, y: 20, w: 300, h: 200 });
  expect([[1, 2], [3, 4]]).toContainEqual(entriesOf(board, "elements")["a/at"]);
});

test("[BOARD-14] of two people who write the text of one element one stands", () => {
  const board = boardWith(element("a", "sticky", { text: "Plan" }));
  merging(board, personPuts(board, { "a/text": "Plan A" }), personPuts(board, { "a/text": "Plan B" }));

  expect(["Plan A", "Plan B"]).toContain(entriesOf(board, "elements")["a/text"]);
});

test("[BOARD-15] a board holds as many elements as its host lets it", () => {
  const board = boardWith(element("a", "sticky"));
  const { edit } = createBoardDocument({ maxElements: 1 });

  expect(refusalOf(edit(opened(board), { ops: [{ op: "insert", root: "elements", things: [{ id: "b", kind: "sticky" }], at: { side: "end" } }], random: seeded(1) }))).toStrictEqual({ error: "LimitExceeded", code: "limit", message: "elements would hold 2 and may hold 1: 1 too many." });
});

test("[BOARD-19] whoever follows a board learns which elements changed, and reads each without the others", () => {
  const yjs = opened(bound());
  const told: BoardChange[] = [];
  const stop = followBoard(yjs, (change) => { told.push(change); });
  const does = (...ops: Parameters<ReturnType<typeof bound>["of"]["edit"]>[1]["ops"]): void => { createBoardDocument({ maxElements: 9 }).edit(yjs, { ops, random: seeded(1) }); };
  does({ op: "set", root: "elements", id: "a", set: { fill: "red" } }, { op: "set", root: "elements", id: "b", set: { at: [9, 9] } });
  does({ op: "move", root: "elements", ids: ["a"], at: { side: "end" } });
  does({ op: "delete", root: "elements", ids: ["b"], force: true });
  stop();
  does({ op: "set", root: "elements", id: "a", set: { fill: "blue" } });

  expect(told).toStrictEqual([
    { ids: new Set(["a", "b"]), isRearranged: false },
    { ids: new Set(["a"]), isRearranged: true },
    { ids: new Set(["b"]), isRearranged: true },
  ]);
  expect([readElement(yjs, "a"), readElement(yjs, "b"), readElement(yjs, "none")]).toStrictEqual([readBoard(yjs).elements.get("a"), undefined, undefined]);
});
