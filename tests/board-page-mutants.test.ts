import { bindableAt, type Board, type BoardElement, drafted } from "@agentpages/board";
import { applied, type DocumentLayout, EditRefused, type Entries } from "@agentpages/things";
import { CURSOR_PATTERN } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { agentOf, started } from "./support/app.ts";
import { boardWith, element, point, shapeAt } from "./support/board.ts";
import { REVISIONS } from "./support/mcp.ts";
import { world } from "./support/store.ts";
import { readingOf } from "./support/things-live.ts";

const NONE = { sets: new Map(), adds: { things: [], into: null } };

const elementList = (board: Board, id: string): BoardElement[] => {
  const found = board.elements.get(id);
  return found === undefined ? [] : [found];
};

const plainInstructions = async (): Promise<string> => {
  const [, connect] = REVISIONS[0] ?? [];
  if (connect === undefined) return "";
  return (await connect({ target: world() })).getInstructions() ?? "";
};

const fullInstructions = async (): Promise<string> => (await agentOf(await started())).getInstructions() ?? "";

test("[PROSE-3] [BOARD-1] server instructions omit document and board sections when absent, and include boards when present", async () => {
  const plain = await plainInstructions();
  const full = await fullInstructions();

  expect(plain.split("\n\n")).toHaveLength(2);
  expect(plain).not.toContain("doc_edit");
  expect(plain).not.toContain("board_edit");
  expect(full).toContain("\n\nMake a whiteboard");
  expect(full).toContain("board_edit");
});

test("[THING-12] a cycle in existing things is refused as exceeding depth instead of looping", () => {
  const layout: DocumentLayout = {
    values: new Map(),
    things: new Map([["elements", { kinds: new Map([["group", { holds: new Set(["group"]), fault: () => {} }]]), most: 10 }]]),
  };
  const entries: Entries = new Map([
    [
      "elements",
      new Map<string, unknown>([
        ["a/kind", "group"],
        ["a/place", { parent: "b", order: "V" }],
        ["b/kind", "group"],
        ["b/place", { parent: "a", order: "V" }],
      ]),
    ],
  ]);

  expect(() => applied({ layout, entries, random: () => 0.5 }, [])).toThrow(EditRefused);
});

test("[BOARD-19] bindableAt prefers an element that holds the point over one that is merely near, and grows boxes on both axes", () => {
  const board = readingOf(
    boardWith(
      element("under", "shape", { at: [100, 100], size: [40, 20] }),
      element("over", "shape", { at: [145, 100], size: [40, 20] }),
    ),
  );
  const elements = [...board.elements.values()];
  const under = elementList(board, "under");

  expect(bindableAt(elements, { at: point(138, 110), near: 10 })?.id).toBe("under");
  expect(bindableAt(under, { at: point(148, 110), near: 10 })?.id).toBe("under");
  expect(bindableAt(under, { at: point(120, 128), near: 10 })?.id).toBe("under");
  expect(bindableAt(under, { at: point(151, 110), near: 10 })).toBeUndefined();
});

test("[BOARD-19] bindableAt respects ellipse outlines and exact boundaries", () => {
  const board = readingOf(
    boardWith(
      element("oval", "shape", { shape: "ellipse", at: [0, 0], size: [100, 100] }),
      element("box", "shape", { shape: "rect", at: [0, 0], size: [100, 100] }),
    ),
  );
  const oval = elementList(board, "oval");
  const box = elementList(board, "box");

  expect(bindableAt(oval, { at: point(90, 90), near: 0 })).toBeUndefined();
  expect(bindableAt(oval, { at: point(100, 50), near: 0 })?.id).toBe("oval");
  expect(bindableAt(oval, { at: point(50, 50), near: 0 })?.id).toBe("oval");
  expect(bindableAt(box, { at: point(100, 50), near: 0 })?.id).toBe("box");
});

test("[WHITEBOARD-7] drafted adds nested elements, skips incomplete or dangling lines, and tracks parent and children", () => {
  const board = readingOf(boardWith(shapeAt("a", [0, 0]), element("g", "group", { holds: [element("inG", "sticky")] })));
  const draft = drafted(board, {
    sets: new Map(),
    adds: {
      into: "g",
      things: [
        { kind: "sticky" },
        { id: "badLine", kind: "line" },
        { id: "dangling", kind: "line", set: { from: { element: "missing" }, to: { element: "a" } } },
        { id: "addedInG", kind: "sticky" },
        { id: "sub", kind: "group", holds: [{ id: "inSub", kind: "sticky" }] },
      ],
    },
  });

  expect(draft.elements.has("")).toBe(true);
  expect(draft.elements.has("badLine")).toBe(false);
  expect(draft.elements.has("dangling")).toBe(false);
  expect(draft.childrenOf(null)).toStrictEqual(["a", "g"]);
  expect(draft.childrenOf("g")).toStrictEqual(["inG", "", "addedInG", "sub"]);
  expect(draft.childrenOf("sub")).toStrictEqual(["inSub"]);
  expect(draft.parentOf("inG")).toBe("g");
  expect(draft.parentOf("addedInG")).toBe("g");
  expect(draft.parentOf("a")).toBeNull();
});

test("[WHITEBOARD-7] drafted reuses bundles when ends do not change and recomputes bundles when lines are added or rebound", () => {
  const board = readingOf(
    boardWith(
      shapeAt("a", [0, 0]),
      shapeAt("b", [300, 0]),
      shapeAt("c", [600, 0]),
      element("l1", "line", { from: { element: "a" }, to: { element: "b" } }),
      element("l2", "line", { from: { element: "a" }, to: { element: "c" } }),
    ),
  );
  const unchanged = drafted(board, { ...NONE, sets: new Map([["a", { text: "moved" }]]) });
  const addedLine = drafted(board, { sets: new Map(), adds: { into: null, things: [{ id: "l3", kind: "line", set: { from: { element: "a" }, to: { element: "b" } } }] } });
  const reboundTo = drafted(board, { ...NONE, sets: new Map([["a", { text: "x" }], ["l2", { to: { element: "b" } }]]) });
  const reboundFrom = drafted(board, { ...NONE, sets: new Map([["a", { text: "x" }], ["l2", { from: { element: "b" } }]]) });

  expect(unchanged.bundleOf).toBe(board.bundleOf);
  expect(addedLine.bundleOf("l1").map(({ id }) => id)).toStrictEqual(["l1", "l3"]);
  expect(reboundTo.bundleOf("l1").map(({ id }) => id)).toStrictEqual(["l1", "l2"]);
  expect(reboundFrom.bundleOf("l2").map(({ id }) => id)).toStrictEqual(["l2"]);
  expect(reboundFrom.bundleOf).not.toBe(board.bundleOf);
});

test("[STORE-8] CURSOR_PATTERN rejects control characters at either end", () => {
  expect([CURSOR_PATTERN.test("abc~ "), CURSOR_PATTERN.test("\nabc"), CURSOR_PATTERN.test("abc\n")]).toStrictEqual([true, false, false]);
});
