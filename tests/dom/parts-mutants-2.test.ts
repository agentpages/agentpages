import { areaAt, aroundAll, aroundPoints, caughtBetween, holdsPoint, levelArea, type ToolButton, Tools, turned, turnedPoint, widened } from "@agentpages/parts";
import { expect, onTestFinished, test, vi } from "vitest";

const sampleTools: readonly ToolButton<"undo" | "pen" | "alt">[] = [
  { name: "undo", label: "Undo", keys: "Mod+Shift+Z", icon: "M1 2" },
  { name: "alt", label: "Alt", keys: "Alt+K", icon: "M3 4" },
  { name: "pen", label: "Pen", icon: "M5 6" },
];

const withAgent = (agent: string): void => {
  const spy = vi.spyOn(navigator, "userAgent", "get").mockReturnValue(agent);
  onTestFinished(() => { spy.mockRestore(); });
};

const atAngle = (deg: number): { x: number; y: number } => ({
  x: 50 + 100 * Math.cos((deg * Math.PI) / 180),
  y: 50 + 100 * Math.sin((deg * Math.PI) / 180),
});

const buttonOf = (bar: Tools<string>, at: number): HTMLButtonElement => {
  const button = bar.element.querySelectorAll("button")[at];
  if (button === undefined) throw new Error(`Missing button ${String(at)}`);
  return button;
};

test("[WHITEBOARD-3] Tools renders non-Mac shortcuts, SVG icons, click dispatch, allow, and press", () => {
  withAgent("Mozilla/5.0 (X11; Linux x86_64)");
  const clicked: string[] = [];
  const bar = new Tools<string>("Drawing", { tools: sampleTools, does: (name) => { clicked.push(name); } });
  const [undo, alt, pen] = [buttonOf(bar, 0), buttonOf(bar, 1), buttonOf(bar, 2)];
  const svg = undo.querySelector("svg");
  const path = svg?.querySelector("path");

  expect([bar.element.className, bar.element.getAttribute("role"), bar.element.getAttribute("aria-label"), bar.element.querySelectorAll("button").length]).toStrictEqual(["tools", "group", "Drawing", 3]);
  expect([undo.type, undo.className, undo.title, undo.getAttribute("aria-label"), undo.getAttribute("aria-keyshortcuts")]).toStrictEqual([
    "button",
    "undo",
    "Undo (Ctrl+Shift+Z)",
    "Undo",
    "Control+Shift+Z",
  ]);
  expect([alt.title, alt.getAttribute("aria-keyshortcuts"), pen.title, pen.hasAttribute("aria-keyshortcuts")]).toStrictEqual(["Alt (Alt+K)", "Alt+K", "Pen", false]);
  expect([svg?.getAttribute("viewBox"), svg?.getAttribute("aria-hidden"), path?.getAttribute("d")]).toStrictEqual(["0 0 20 20", "true", "M1 2"]);

  pen.click();
  bar.allow((name) => name === "pen");
  bar.press("pen", true);
  const pressed = pen.getAttribute("aria-pressed");
  bar.press("pen", false);
  bar.press("missing", true);

  expect([clicked, undo.disabled, alt.disabled, pen.disabled, pressed, pen.getAttribute("aria-pressed")]).toStrictEqual([["pen"], true, true, false, "true", "false"]);
});

test("[WHITEBOARD-3] Tools formats Mac modifier glyphs and Meta keyshortcuts", () => {
  withAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X)");
  const bar = new Tools("Mac", { tools: sampleTools, does: () => {} });
  const [undo, alt] = [...bar.element.querySelectorAll("button")];

  expect([undo?.title, undo?.getAttribute("aria-keyshortcuts")]).toStrictEqual(["Undo (⌘⇧Z)", "Meta+Shift+Z"]);
  expect([alt?.title, alt?.getAttribute("aria-keyshortcuts")]).toStrictEqual(["Alt (⌥K)", "Alt+K"]);
});

test("[WHITEBOARD-7] area geometry computes bounds, point containment, touch boundaries, and widening", () => {
  expect(aroundPoints([{ x: 10, y: 20 }, { x: 40, y: 70 }, { x: 25, y: 30 }])).toStrictEqual({ left: 10, top: 20, width: 30, height: 50 });
  expect(aroundAll([{ left: 10, top: 20, width: 30, height: 40 }, { left: 50, top: 10, width: 20, height: 80 }])).toStrictEqual({
    left: 10,
    top: 10,
    width: 60,
    height: 80,
  });
  expect(widened({ left: 10, top: 20, width: 30, height: 40 }, 5)).toStrictEqual({ left: 5, top: 15, width: 40, height: 50 });

  const box = { left: 10, top: 20, width: 30, height: 40 };
  expect([
    holdsPoint(box, { x: 10, y: 20 }),
    holdsPoint(box, { x: 40, y: 60 }),
    holdsPoint(box, { x: 9, y: 30 }),
    holdsPoint(box, { x: 41, y: 30 }),
    holdsPoint(box, { x: 20, y: 19 }),
    holdsPoint(box, { x: 20, y: 61 }),
  ]).toStrictEqual([true, true, false, false, false, false]);

  const things = new Map([
    ["leftEdge", { left: 0, top: 25, width: 10, height: 10 }],
    ["leftMiss", { left: 0, top: 25, width: 9, height: 10 }],
    ["rightEdge", { left: 50, top: 25, width: 10, height: 10 }],
    ["rightMiss", { left: 51, top: 25, width: 10, height: 10 }],
    ["topEdge", { left: 25, top: 10, width: 10, height: 10 }],
    ["topMiss", { left: 25, top: 9, width: 10, height: 10 }],
    ["botEdge", { left: 25, top: 60, width: 10, height: 10 }],
    ["botMiss", { left: 25, top: 61, width: 10, height: 10 }],
  ]);
  expect(caughtBetween([{ x: 10, y: 20 }, { x: 50, y: 60 }], things)).toStrictEqual(["leftEdge", "rightEdge", "topEdge", "botEdge"]);
});

test("[WHITEBOARD-7] turn geometry rotates points, computes level boxes, and snaps stepped or eased angles", () => {
  const rotated = turnedPoint({ x: 10, y: 20 }, 30);
  expect(rotated.x).toBeCloseTo(10 * Math.cos(Math.PI / 6) - 20 * Math.sin(Math.PI / 6), 6);
  expect(rotated.y).toBeCloseTo(10 * Math.sin(Math.PI / 6) + 20 * Math.cos(Math.PI / 6), 6);

  expect(areaAt({ x: 50, y: 80 }, { width: 20, height: 40 })).toStrictEqual({ left: 40, top: 60, width: 20, height: 40 });

  const leveled = levelArea({ left: 10, top: 20, width: 100, height: 40, angle: 90 });
  expect(leveled.left).toBeCloseTo(40, 6);
  expect(leveled.top).toBeCloseTo(-10, 6);
  expect(leveled.width).toBeCloseTo(40, 6);
  expect(leveled.height).toBeCloseTo(100, 6);

  const box = { left: 0, top: 0, width: 100, height: 100, angle: 0 };
  const from = atAngle(30);

  expect(turned(box, { from, to: atAngle(52), isStepped: true }).angle).toBe(15);
  expect(turned(box, { from, to: atAngle(53), isStepped: true }).angle).toBe(30);
  expect(turned(box, { from, to: atAngle(73), isStepped: false }).angle).toBe(45);
  expect(turned(box, { from, to: atAngle(72), isStepped: false }).angle).toBe(42);
  expect(turned(box, { from, to: atAngle(50), isStepped: false }).angle).toBe(20);
  expect(turned({ ...box, angle: 170 }, { from, to: atAngle(50), isStepped: false }).angle).toBe(-170);
  expect(turned({ ...box, angle: -170 }, { from, to: atAngle(10), isStepped: false }).angle).toBe(170);
  expect(turned({ ...box, angle: 180 }, { from, to: atAngle(30), isStepped: false }).angle).toBe(180);
});
