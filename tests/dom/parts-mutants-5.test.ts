import { awaitHold, followPointer, type PointerNow, scrollAtEdges } from "@agentpages/parts";
import { expect, onTestFinished, test, vi } from "vitest";
import { manualTimers } from "../support/bridge.ts";
import { asWorkedIn, drawFrame } from "../support/worked-in.ts";

const ptr = (type: string, init: PointerEventInit = {}): PointerEvent =>
  new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: "mouse", ...init });

const startDrag = (on: HTMLElement, pressed: PointerEvent): { events: unknown[]; cancel: () => void } => {
  const events: unknown[] = [];
  const cancel = followPointer({
    on,
    pressed,
    begin: () => {
      events.push("begin");
      return {
        move: (now: PointerNow) => { events.push(["move", now]); },
        drop: () => { events.push("drop"); },
        cancel: () => { events.push("cancel"); },
      };
    },
    click: () => { events.push("click"); },
  });
  return { events, cancel };
};

test("[WHITEBOARD-7] followPointer enforces mouse and touch slack, pointerId filtering, and pending flush on drop", () => {
  asWorkedIn();
  const on = document.createElement("div");
  const capture = vi.spyOn(on, "setPointerCapture");
  const addListener = vi.spyOn(on, "addEventListener");

  const mouseClick = startDrag(on, ptr("pointerdown", { clientX: 10, clientY: 20, pointerId: 5 }));
  expect(capture).toHaveBeenCalledWith(5);
  const lostCall = addListener.mock.calls.find(([event]) => event === "lostpointercapture");
  expect(lostCall?.[2]).toHaveProperty("signal");
  on.dispatchEvent(ptr("pointermove", { clientX: 100, clientY: 20, pointerId: 9 }));
  on.dispatchEvent(ptr("pointerup", { clientX: 100, clientY: 20, pointerId: 9 }));
  expect(mouseClick.events).toStrictEqual([]);
  on.dispatchEvent(ptr("pointermove", { clientX: 12, clientY: 20, pointerId: 5 }));
  const preKey = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
  window.dispatchEvent(preKey);
  expect(preKey.defaultPrevented).toBe(false);
  on.dispatchEvent(ptr("pointerup", { clientX: 12, clientY: 20, pointerId: 5 }));
  expect(mouseClick.events).toStrictEqual(["click"]);

  const touchClick = startDrag(on, ptr("pointerdown", { clientX: 10, clientY: 20, pointerType: "touch" }));
  on.dispatchEvent(ptr("pointermove", { clientX: 17, clientY: 20, pointerType: "touch" }));
  on.dispatchEvent(ptr("pointerup", { clientX: 17, clientY: 20, pointerType: "touch" }));
  expect(touchClick.events).toStrictEqual(["click"]);

  const touchDrag = startDrag(on, ptr("pointerdown", { clientX: 10, clientY: 20, pointerType: "touch" }));
  on.dispatchEvent(ptr("pointermove", { clientX: 10, clientY: 28, pointerType: "touch" }));
  on.dispatchEvent(ptr("pointermove", { clientX: 10, clientY: 21, pointerType: "touch" }));
  on.dispatchEvent(ptr("pointerup", { clientX: 10, clientY: 21, pointerType: "touch" }));
  expect(touchDrag.events).toStrictEqual(["begin", ["move", { at: { x: 10, y: 21 }, shift: false, alt: false }], "drop"]);
});

test("[WHITEBOARD-7] followPointer captures Shift/Alt/Escape keys, lostpointercapture, and cancels pending frames", () => {
  asWorkedIn();
  const on = document.createElement("div");
  document.body.append(on);
  onTestFinished(() => { on.remove(); });
  const bubbled = vi.fn<() => void>();
  on.addEventListener("keydown", bubbled);
  on.addEventListener("keyup", bubbled);

  const drag = startDrag(on, ptr("pointerdown", { clientX: 10, clientY: 20 }));
  on.dispatchEvent(ptr("pointermove", { clientX: 13, clientY: 20 }));
  on.dispatchEvent(ptr("pointermove", { clientX: 14, clientY: 20 }));
  drawFrame();

  const shiftDown = new KeyboardEvent("keydown", { key: "Shift", shiftKey: true, bubbles: true, cancelable: true });
  on.dispatchEvent(shiftDown);
  expect([shiftDown.defaultPrevented, bubbled.mock.calls.length]).toStrictEqual([true, 0]);
  drawFrame();

  const altUp = new KeyboardEvent("keyup", { key: "Alt", shiftKey: true, altKey: true, bubbles: true, cancelable: true });
  on.dispatchEvent(altUp);
  expect([altUp.defaultPrevented, bubbled.mock.calls.length]).toStrictEqual([true, 0]);
  drawFrame();

  const otherKey = new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true });
  on.dispatchEvent(otherKey);
  expect(otherKey.defaultPrevented).toBe(true);
  drawFrame();

  on.dispatchEvent(ptr("pointermove", { clientX: 25, clientY: 20 }));
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
  drawFrame();
  expect(drag.events).toStrictEqual([
    "begin",
    ["move", { at: { x: 14, y: 20 }, shift: false, alt: false }],
    ["move", { at: { x: 14, y: 20 }, shift: true, alt: false }],
    ["move", { at: { x: 14, y: 20 }, shift: true, alt: true }],
    "cancel",
  ]);

  const lost = startDrag(on, ptr("pointerdown", { clientX: 10, clientY: 20 }));
  on.dispatchEvent(ptr("pointermove", { clientX: 10, clientY: 23 }));
  on.dispatchEvent(new Event("lostpointercapture"));
  drawFrame();
  expect(lost.events).toStrictEqual(["begin", "cancel"]);
});

test("[WHITEBOARD-2] scrollAtEdges scrolls proportionally near all four edges and stops when cancelled", () => {
  asWorkedIn();
  const el = document.createElement("div");
  const deltas: [number, number][] = [];
  Object.assign(el, {
    getBoundingClientRect: () => ({ left: 100, right: 300, top: 50, bottom: 250 }),
    scrollBy: (dx: number, dy: number) => {
      deltas.push([dx, dy]);
      el.scrollLeft = Math.max(0, el.scrollLeft + dx);
      el.scrollTop = Math.max(0, el.scrollTop + dy);
    },
  });
  el.scrollLeft = 50;
  el.scrollTop = 50;

  let point = { x: 200, y: 150 };
  const scrolled = vi.fn<() => void>();
  const stop = scrollAtEdges(el, { at: () => point, scrolled });

  drawFrame();
  expect([deltas.at(-1), scrolled.mock.calls.length]).toStrictEqual([[0, 0], 0]);

  point = { x: 124, y: 150 };
  drawFrame();
  expect([deltas.at(-1), scrolled.mock.calls.length]).toStrictEqual([[-7, 0], 1]);

  point = { x: 200, y: 226 };
  drawFrame();
  expect([deltas.at(-1), scrolled.mock.calls.length]).toStrictEqual([[0, 7], 2]);

  point = { x: 276, y: 74 };
  drawFrame();
  expect([deltas.at(-1), scrolled.mock.calls.length]).toStrictEqual([[7, -7], 3]);

  point = { x: 0, y: 300 };
  drawFrame();
  expect([deltas.at(-1), scrolled.mock.calls.length]).toStrictEqual([[-14, 14], 4]);

  point = { x: 400, y: 0 };
  drawFrame();
  expect([deltas.at(-1), scrolled.mock.calls.length]).toStrictEqual([[14, -14], 5]);

  stop();
  drawFrame();
  expect(deltas).toHaveLength(6);
});

test("[WHITEBOARD-7] awaitHold fires held after 300ms and cleans up listeners", () => {
  const on = document.createElement("div");
  const timers = manualTimers();

  const held = vi.fn<() => void>();
  const tapped = vi.fn<() => void>();
  const cancel = vi.fn<() => void>();
  const trackedTimers = {
    after: (ms: number, run: () => void) => {
      const stop = timers.after(ms, run);
      return () => {
        cancel();
        stop();
      };
    },
  };
  awaitHold({ on, pressed: ptr("pointerdown", { clientX: 10, clientY: 20 }), timers: trackedTimers, held, tapped });
  on.dispatchEvent(ptr("pointermove", { clientX: 18, clientY: 20 }));
  timers.advance(299);
  expect(held).not.toHaveBeenCalled();
  timers.advance(1);
  on.dispatchEvent(ptr("pointercancel"));
  on.dispatchEvent(ptr("pointermove", { clientX: 40, clientY: 20 }));
  on.dispatchEvent(ptr("pointerup", { clientX: 18, clientY: 20 }));
  expect([held.mock.calls.length, tapped.mock.calls.length, cancel.mock.calls.length]).toStrictEqual([1, 0, 0]);
});

test("[WHITEBOARD-7] awaitHold fires tapped on early release and cancels on move beyond 8px or pointercancel", () => {
  const on = document.createElement("div");
  const timers = manualTimers();

  const held2 = vi.fn<() => void>();
  const tapped2 = vi.fn<() => void>();
  awaitHold({ on, pressed: ptr("pointerdown", { clientX: 10, clientY: 20 }), timers, held: held2, tapped: tapped2 });
  on.dispatchEvent(ptr("pointerup", { clientX: 10, clientY: 20 }));
  timers.advance(300);
  expect([held2.mock.calls.length, tapped2.mock.calls.length]).toStrictEqual([0, 1]);

  const held3 = vi.fn<() => void>();
  const tapped3 = vi.fn<() => void>();
  awaitHold({ on, pressed: ptr("pointerdown", { clientX: 10, clientY: 20 }), timers, held: held3, tapped: tapped3 });
  on.dispatchEvent(ptr("pointermove", { clientX: 16, clientY: 26 }));
  timers.advance(300);
  on.dispatchEvent(ptr("pointerup", { clientX: 16, clientY: 26 }));
  expect([held3.mock.calls.length, tapped3.mock.calls.length]).toStrictEqual([0, 0]);

  const held4 = vi.fn<() => void>();
  const tapped4 = vi.fn<() => void>();
  awaitHold({ on, pressed: ptr("pointerdown", { clientX: 10, clientY: 20 }), timers, held: held4, tapped: tapped4 });
  on.dispatchEvent(ptr("pointercancel"));
  timers.advance(300);
  on.dispatchEvent(ptr("pointerup"));
  expect([held4.mock.calls.length, tapped4.mock.calls.length]).toStrictEqual([0, 0]);
});
