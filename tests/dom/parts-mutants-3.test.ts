import { carried, cursorOf, Levels, pickedBy, pickedWithin, REACHES, resized, shifted, stretched, toggled } from "@agentpages/parts";
import { expect, test } from "vitest";

const hand = (init: { x: number; y: number; shift?: boolean; alt?: boolean }) => ({
  at: { x: init.x, y: init.y },
  by: { x: init.x, y: init.y },
  shift: init.shift ?? false,
  alt: init.alt ?? false,
});

test("[WHITEBOARD-7] REACHES and cursorOf map every handle and rotated angle to its resize cursor", () => {
  expect(Object.entries(REACHES).map(([handle, delta]) => [handle, delta.x, delta.y])).toStrictEqual([
    ["nw", -1, -1],
    ["n", 0, -1],
    ["ne", 1, -1],
    ["e", 1, 0],
    ["se", 1, 1],
    ["s", 0, 1],
    ["sw", -1, 1],
    ["w", -1, 0],
  ]);
  expect([
    cursorOf("nw", 0),
    cursorOf("n", 0),
    cursorOf("ne", 0),
    cursorOf("e", 0),
    cursorOf("nw", 45),
    cursorOf("nw", -45),
    cursorOf("n", 90),
    cursorOf("nw", -90),
    cursorOf("nw", 22),
    cursorOf("nw", 23),
  ]).toStrictEqual([
    "nwse-resize",
    "ns-resize",
    "nesw-resize",
    "ew-resize",
    "ns-resize",
    "ew-resize",
    "ew-resize",
    "nesw-resize",
    "nwse-resize",
    "ns-resize",
  ]);
});

test("[WHITEBOARD-7] resized preserves unpulled sides, ratio growth, minimum size, and rotation", () => {
  const narrow = resized({ left: 10, top: 20, width: 4, height: 20, angle: 0 }, { handle: "s", by: { x: 0, y: 10 }, keepsRatio: false });
  const flat = resized({ left: 10, top: 20, width: 20, height: 4, angle: 0 }, { handle: "e", by: { x: 10, y: 0 }, keepsRatio: false });
  expect([narrow.width, narrow.height, flat.width, flat.height]).toStrictEqual([4, 30, 30, 4]);

  const tie = resized({ left: 0, top: 0, width: 100, height: 100, angle: 0 }, { handle: "se", by: { x: 50, y: -50 }, keepsRatio: true });
  const downWins = resized({ left: 0, top: 0, width: 100, height: 100, angle: 0 }, { handle: "se", by: { x: 10, y: 60 }, keepsRatio: true });
  const floored = resized({ left: 0, top: 0, width: 40, height: 20, angle: 0 }, { handle: "se", by: { x: -39, y: -19 }, keepsRatio: true });
  expect([tie.width, tie.height, downWins.width, downWins.height, floored.width, floored.height]).toStrictEqual([150, 150, 160, 160, 16, 8]);

  const turned = resized({ left: 10, top: 20, width: 100, height: 40, angle: 90 }, { handle: "e", by: { x: 0, y: 20 }, keepsRatio: false });
  expect(turned.width).toBeCloseTo(120, 6);
  expect(turned.height).toBeCloseTo(40, 6);
});

test("[WHITEBOARD-7] carried scales and translates a child box with its parent", () => {
  const moved = carried(
    { left: 20, top: 30, width: 10, height: 15, extra: "ok" },
    [
      { left: 10, top: 10, width: 50, height: 40 },
      { left: 100, top: 200, width: 150, height: 80 },
    ],
  );
  expect(moved).toStrictEqual({ left: 130, top: 240, width: 30, height: 30, extra: "ok" });
});

test("[WHITEBOARD-7] shifted locks to the stronger axis with Shift and skips snapping with Alt", () => {
  const area = { left: 10, top: 20, width: 40, height: 30 };
  const levels = new Levels([{ left: 32, top: 22, width: 40, height: 30 }], 1);

  expect(shifted(area, { now: hand({ x: 20, y: 5, shift: true, alt: true }), levels })).toStrictEqual({ by: { x: 20, y: 0 }, guides: [] });
  expect(shifted(area, { now: hand({ x: 5, y: 20, shift: true, alt: true }), levels })).toStrictEqual({ by: { x: 0, y: 20 }, guides: [] });
  expect(shifted(area, { now: hand({ x: 10, y: -10, shift: true, alt: true }), levels })).toStrictEqual({ by: { x: 10, y: 0 }, guides: [] });

  const lockX = shifted(area, { now: hand({ x: 20, y: 2, shift: true }), levels });
  expect(lockX.by).toStrictEqual({ x: 22, y: 0 });
  expect(lockX.guides.every((guide) => guide.axis === "x")).toBe(true);

  const lockY = shifted(area, { now: hand({ x: 2, y: 4, shift: true }), levels });
  expect(lockY.by).toStrictEqual({ x: 0, y: 2 });
  expect(lockY.guides.every((guide) => guide.axis === "y")).toBe(true);

  const free = shifted(area, { now: hand({ x: 20, y: 4 }), levels });
  expect(free.by).toStrictEqual({ x: 22, y: 2 });
  expect(free.guides.length).toBeGreaterThan(1);
});

test("[WHITEBOARD-7] stretched snaps only the dragged handle edges and bypasses snap on Alt, Shift, or angle", () => {
  const box = { left: 10, top: 20, width: 100, height: 50, angle: 0 };
  const levels = new Levels(
    [
      { left: 12, top: 18, width: 120, height: 64 },
      { left: 60, top: 45, width: 10, height: 10 },
    ],
    1,
  );

  expect(stretched(box, { handle: "e", now: hand({ x: 20, y: 0, alt: true }), levels }).guides).toStrictEqual([]);
  expect(stretched(box, { handle: "se", now: hand({ x: 20, y: 0, shift: true }), levels })).toStrictEqual({
    to: { left: 10, top: 20, width: 120, height: 60, angle: 0 },
    guides: [],
  });
  expect(stretched({ ...box, angle: 15 }, { handle: "e", now: hand({ x: 20, y: 0 }), levels }).guides).toStrictEqual([]);

  const east = stretched(box, { handle: "e", now: hand({ x: 20, y: 0 }), levels });
  expect([east.to.width, east.guides.map((g) => [g.axis, g.at])]).toStrictEqual([122, [["x", 132]]]);

  const west = stretched(box, { handle: "w", now: hand({ x: 0, y: 0 }), levels });
  expect([west.to.left, west.guides.map((g) => [g.axis, g.at])]).toStrictEqual([12, [["x", 12]]]);

  const north = stretched(box, { handle: "n", now: hand({ x: 0, y: 0 }), levels });
  expect([north.to.top, north.guides.map((g) => [g.axis, g.at])]).toStrictEqual([18, [["y", 18]]]);

  const south = stretched(box, { handle: "s", now: hand({ x: 0, y: 10 }), levels });
  expect([south.to.height, south.guides.map((g) => [g.axis, g.at])]).toStrictEqual([62, [["y", 82]]]);

  const ratioCheckLevels = new Levels([{ left: 0, top: 82, width: 10, height: 10 }], 1);
  const corner = stretched(box, { handle: "se", now: hand({ x: 20, y: 0 }), levels: ratioCheckLevels });
  expect([corner.to.width, corner.to.height, corner.guides]).toStrictEqual([120, 50, []]);
});

test("[WHITEBOARD-8] pickedBy, pickedWithin, and toggled navigate nested groups and toggle selection", () => {
  expect(pickedBy({ path: ["g1", "g2", "leaf"], passed: 0 }, ["g1", "g2", "leaf"])).toBe("leaf");
  expect(pickedBy({ path: ["g1", "g2", "leaf"], passed: 0 }, ["g1", "other"])).toBe("g2");
  expect(pickedBy({ path: ["g1", "g2", "leaf"], passed: 2 }, ["g1"])).toBe("leaf");
  expect(pickedBy({ path: [], passed: 0 }, [])).toBeUndefined();
  expect(pickedWithin(["g1", "g2"], "g1")).toBe("g2");
  expect(pickedWithin(["g1", "g2"], "g2")).toBe("g2");
  expect(toggled(["a", "b"], "c")).toStrictEqual(["a", "b", "c"]);
  expect(toggled(["a", "b"], "a")).toStrictEqual(["b"]);
});
