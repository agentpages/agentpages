import { ALL_PARTS, guidesOf, Levels, NO_MARKS, Overlay, slotAt, snapBy } from "@agentpages/parts";
import { expect, test } from "vitest";

const child = (root: HTMLElement, selector: string): HTMLElement => {
  const found = root.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`missing ${selector}`);
  return found;
};

test("[WHITEBOARD-10] slotAt finds the nearest box along x or y and places the slot line on the right side", () => {
  const areas = [
    { left: 10, top: 20, width: 40, height: 30 },
    { left: 100, top: 80, width: 50, height: 40 },
  ];

  expect(slotAt({ x: 0, y: 0 }, { areas: [], axis: "x", gap: 4 })).toBeUndefined();
  expect(slotAt({ x: 30, y: 35 }, { areas, axis: "x", gap: 4 })).toStrictEqual({
    beside: 0,
    side: "before",
    line: { left: 6, top: 20, width: 0, height: 30 },
  });
  expect(slotAt({ x: 31, y: 35 }, { areas, axis: "x", gap: 4 })).toStrictEqual({
    beside: 0,
    side: "after",
    line: { left: 54, top: 20, width: 0, height: 30 },
  });
  expect(slotAt({ x: 120, y: 100 }, { areas, axis: "y", gap: 6 })).toStrictEqual({
    beside: 1,
    side: "before",
    line: { left: 100, top: 74, width: 50, height: 0 },
  });
  expect(slotAt({ x: 120, y: 101 }, { areas, axis: "y", gap: 6 })).toStrictEqual({
    beside: 1,
    side: "after",
    line: { left: 100, top: 126, width: 50, height: 0 },
  });
  expect(slotAt({ x: 125, y: 10 }, { areas, axis: "x", gap: 4 })?.beside).toBe(1);
  expect(slotAt({ x: 60, y: 35 }, { areas, axis: "x", gap: 4 })?.beside).toBe(0);
});

test("[WHITEBOARD-10] slotAt measures distance to box edges along both axes", () => {
  const vertical = [
    { left: 10, top: 20, width: 40, height: 30 },
    { left: 10, top: 100, width: 40, height: 30 },
  ];
  const wide = [
    { left: 70, top: 80, width: 20, height: 40 },
    { left: 100, top: 80, width: 200, height: 40 },
  ];
  expect(slotAt({ x: 30, y: 60 }, { areas: vertical, axis: "y", gap: 4 })?.beside).toBe(0);
  expect(slotAt({ x: 125, y: 100 }, { areas: wide, axis: "x", gap: 4 })?.beside).toBe(1);
});

test("[WHITEBOARD-7] snapBy, guidesOf, and Levels snap to nearest targets within scale-adjusted reach", () => {
  expect(ALL_PARTS).toStrictEqual({ x: [0, 0.5, 1], y: [0, 0.5, 1] });

  const area = { left: 10, top: 20, width: 40, height: 20 };
  const targets = [
    { left: 14, top: 18, width: 10, height: 10 },
    { left: 8, top: 26, width: 10, height: 10 },
  ];
  expect(snapBy(area, { targets, parts: ALL_PARTS, within: 6 })).toStrictEqual({ x: -2, y: 1 });
  expect(snapBy({ left: 10, top: 20, width: 20, height: 20 }, { targets: [{ left: 16, top: 50, width: 10, height: 10 }], parts: { x: [0], y: [0] }, within: 6 })).toStrictEqual({
    x: 6,
    y: 0,
  });
  expect(snapBy({ left: 10, top: 20, width: 20, height: 20 }, { targets: [{ left: 16.1, top: 50, width: 10, height: 10 }], parts: { x: [0], y: [0] }, within: 6 })).toStrictEqual({
    x: 0,
    y: 0,
  });

  const zoomed = new Levels([{ left: 13, top: 24, width: 10, height: 10 }], 2);
  expect(zoomed.pull({ left: 10, top: 20, width: 20, height: 20 }, { x: [0], y: [0] })).toStrictEqual({ x: 3, y: 0 });

  const guides = guidesOf(
    { left: 10, top: 20, width: 40, height: 20 },
    {
      targets: [
        { left: 10.24, top: 5, width: 20, height: 10 },
        { left: 10.25, top: 100, width: 20, height: 10 },
        { left: 80, top: 30, width: 10, height: 20 },
      ],
      parts: ALL_PARTS,
    },
  );
  expect(guides).toStrictEqual([
    { axis: "x", at: 10, from: 5, to: 40 },
    { axis: "x", at: 30, from: 5, to: 40 },
    { axis: "y", at: 30, from: 10, to: 90 },
    { axis: "y", at: 40, from: 10, to: 90 },
  ]);
});

test("[WHITEBOARD-7] Overlay projects hover, outlines, marquee, slots, and guides", () => {
  expect(NO_MARKS).toStrictEqual({ hover: [], outlines: [], grip: undefined, guides: [], marquee: [], slots: [] });
  const overlay = new Overlay();
  const grip = child(overlay.element, ".grip");
  expect([overlay.element.className, overlay.element.getAttribute("aria-hidden"), grip.hidden]).toStrictEqual(["overlay", "true", true]);

  overlay.show(
    {
      hover: [{ left: 5, top: 10, width: 20, height: 30, angle: 15 }],
      outlines: [{ left: 1, top: 2, width: 3, height: 4, angle: 0 }],
      marquee: [{ left: 2, top: 3, width: 10, height: 20 }],
      slots: [{ left: 4, top: 5, width: 0, height: 12 }],
      guides: [
        { axis: "x", at: 10, from: 5, to: 25 },
        { axis: "y", at: 8, from: 2, to: 12 },
      ],
      grip: undefined,
    },
    { scale: 2, origin: { x: 10, y: 20 } },
  );

  const hoverEl = child(overlay.element, ".hover");
  const marqueeEl = child(overlay.element, ".marquee");
  const slotEl = child(overlay.element, ".slot");
  const guides = [...overlay.element.querySelectorAll<HTMLElement>(".guide")];
  expect([hoverEl.style.width, hoverEl.style.height, hoverEl.style.transform]).toStrictEqual(["40px", "60px", "translate(20px, 40px) rotate(15deg)"]);
  expect([marqueeEl.style.width, marqueeEl.style.height, marqueeEl.style.transform]).toStrictEqual(["20px", "40px", "translate(14px, 26px) rotate(0deg)"]);
  expect([slotEl.style.width, slotEl.style.height]).toStrictEqual(["0px", "24px"]);
  expect(guides.map((el) => [el.style.width, el.style.height, el.style.transform])).toStrictEqual([
    ["0px", "40px", "translate(30px, 30px) rotate(0deg)"],
    ["20px", "0px", "translate(14px, 36px) rotate(0deg)"],
  ]);
});

test("[WHITEBOARD-7] Overlay grip enforces handle room thresholds, cursors, isOnlyWidened, and pointerdown", () => {
  const overlay = new Overlay();
  const grip = child(overlay.element, ".grip");
  const pressed: string[] = [];
  overlay.onHandle((handle) => { pressed.push(handle); });
  const se = child(overlay.element, "[data-handle='se']");
  se.dispatchEvent(new MouseEvent("pointerdown"));
  expect([se.className, pressed]).toStrictEqual(["handle", ["se"]]);

  const projection = { scale: 2, origin: { x: 10, y: 20 } };
  overlay.show({ ...NO_MARKS, grip: { area: { left: 0, top: 0, width: 24, height: 23.5, angle: 90 }, canTurn: false } }, projection);
  expect([
    grip.hidden,
    child(grip, "[data-handle='turn']").hidden,
    child(grip, "[data-handle='turn']").style.cursor,
    child(grip, "[data-handle='n']").hidden,
    child(grip, "[data-handle='e']").hidden,
    child(grip, "[data-handle='nw']").hidden,
    child(grip, "[data-handle='n']").style.cursor,
  ]).toStrictEqual([false, true, "", false, true, false, "ew-resize"]);

  overlay.show({ ...NO_MARKS, grip: { area: { left: 0, top: 0, width: 23.5, height: 24, angle: 0 }, canTurn: true } }, projection);
  expect([child(grip, "[data-handle='turn']").hidden, child(grip, "[data-handle='n']").hidden, child(grip, "[data-handle='e']").hidden]).toStrictEqual([false, true, false]);

  overlay.show({ ...NO_MARKS, grip: { area: { left: 0, top: 0, width: 40, height: 40, angle: 0 }, canTurn: true, isOnlyWidened: true } }, projection);
  expect([child(grip, "[data-handle='n']").hidden, child(grip, "[data-handle='s']").hidden, child(grip, "[data-handle='e']").hidden]).toStrictEqual([true, true, false]);

  overlay.show(NO_MARKS, projection);
  expect(grip.hidden).toBe(true);
});
