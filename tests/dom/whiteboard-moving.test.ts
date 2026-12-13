import { expect, test } from "vitest";
import { inserting } from "../support/drawn-boards.ts";
import { room, resized } from "../support/layout.ts";
import { inside } from "../support/opened-view.ts";
import { buttonIn, canvasOf, nodeOf, one, paintedIn, placeOf, pressOn, touch, type ViewedBoard, viewBoard, wheel } from "../support/whiteboard-view.ts";

const SMALL = one("a", "sticky", { at: [0, 0], size: [200, 100] });

const FAR = one("z", "sticky", { at: [9800, 0], size: [200, 100] });

test("[BOARD-18] a small board opens in the middle at 100%, and a large one as a whole, with 48 px around it", async () => {
  const small = placeOf(await viewBoard([SMALL]));
  const wide = placeOf(await viewBoard([SMALL, FAR]));
  const tall = placeOf(await viewBoard([SMALL, one("b", "sticky", { at: [0, 9900], size: [200, 100] })]));

  expect(small).toStrictEqual([400, 250, 1]);
  expect(wide).toStrictEqual([48, 295.48, 0.09]);
  expect(tall).toStrictEqual([494.96, 48, 0.05]);
});

test("[BOARD-18] a board stays whole as it grows and as the view changes its size, until a person moves it", async () => {
  const board = await viewBoard([SMALL]);
  await board.edit({ op: "insert", root: "elements", things: [one("b", "sticky", { at: [300, 0], size: [100, 100] })], at: { side: "end" } });
  const inSight = placeOf(board);
  await board.edit({ op: "insert", root: "elements", things: [FAR], at: { side: "end" } });
  const grown = placeOf(board);
  room.canvas = { width: 500, height: 600 };
  resized();
  const narrow = placeOf(board);
  wheel(board, { deltaX: 1 });
  room.canvas = { width: 1000, height: 600 };
  resized();
  const moved = placeOf(board);
  await board.edit({ op: "insert", root: "elements", things: [one("y", "sticky", { at: [0, 20_000] })], at: { side: "end" } });

  expect([inSight, grown, narrow, moved, placeOf(board)]).toStrictEqual([
    [400, 250, 1],
    [48, 295.48, 0.09],
    [48, 297.98, 0.04],
    [297, 297.98, 0.04],
    [297, 297.98, 0.04],
  ]);
});

test("[WHITEBOARD-2] an empty board starts at its corner, and a person is told that nothing is there", async () => {
  const board = await viewBoard();
  const note = board.element.querySelector<HTMLElement>(".note");
  const empty = [placeOf(board), note?.hidden];
  await board.edit({ op: "insert", root: "elements", things: [SMALL], at: { side: "end" } });

  expect(empty).toStrictEqual([[0, 1], false]);
  expect([placeOf(board), note?.hidden]).toStrictEqual([[400, 250, 1], true]);
});

test.each<[string, WheelEventInit, number[]]>([
  ["moves it", { deltaX: 30, deltaY: 20 }, [370, 230, 1]],
  ["of lines moves it by 18 px for each", { deltaY: 2, deltaMode: 1 }, [400, 214, 1]],
  ["with Ctrl makes it larger about the pointer", { deltaY: -10, ctrlKey: true }, [431.55, 271.03, 1.11]],
  ["with ⌘ makes it smaller", { deltaY: 10, metaKey: true }, [371.45, 230.97, 0.9]],
  ["with Ctrl counts as 24 px at most", { deltaY: 900, ctrlKey: true }, [335.99, 207.33, 0.79]],
  ["with Ctrl counts as 24 px at most the other way", { deltaY: -900, ctrlKey: true }, [481.38, 304.25, 1.27]],
])("[WHITEBOARD-2] a wheel %s, and nothing else scrolls", async (...[, how, place]) => {
  const board = await viewBoard([SMALL]);

  expect(wheel(board, how)).toBe(true);
  expect(placeOf(board)).toStrictEqual(place);
});

const turn = (board: ViewedBoard, { times, ...how }: WheelEventInit & { times: number }): void => { for (let at = 0; at < times; at += 1) wheel(board, how); };

test("[WHITEBOARD-2] a person makes it at most 4 times as large and at least a tenth, and no smaller where all of it is in sight below that", async () => {
  const [small, large] = [await viewBoard([SMALL]), await viewBoard([SMALL, FAR])];
  turn(small, { times: 20, deltaY: -100, ctrlKey: true });
  const largest = placeOf(small).at(-1);
  turn(small, { times: 40, deltaY: 100, ctrlKey: true });
  turn(large, { times: 5, deltaY: 100, ctrlKey: true });

  expect([largest, placeOf(small).at(-1), placeOf(large).at(-1)]).toStrictEqual([4, 0.1, 0.09]);
});

test("[WHITEBOARD-2] a drag moves it with the pointer, by the left or the middle button, and not by the right", async () => {
  const board = await viewBoard([SMALL]);
  const heldAt = (): boolean => "held" in canvasOf(board).dataset;
  touch(board, "move", { at: [90, 90] });
  touch(board, "down", { at: [10, 10], button: 2 });
  touch(board, "move", { at: [60, 60] });
  const right = [placeOf(board), heldAt()];
  touch(board, "down", { at: [10, 10], button: 1 });
  touch(board, "move", { at: [30, 15] });
  touch(board, "move", { at: [40, 20] });
  const middle = [placeOf(board), heldAt()];
  touch(board, "up", { at: [40, 20] });
  touch(board, "move", { at: [90, 90] });

  expect(right).toStrictEqual([[400, 250, 1], false]);
  expect(middle).toStrictEqual([[430, 260, 1], true]);
  expect([placeOf(board), heldAt()]).toStrictEqual([[430, 260, 1], false]);
});

test("[WHITEBOARD-2] the middle button does not start the scrolling of the browser", async () => {
  const board = await viewBoard([SMALL]);
  const isTaken = (button: number): boolean => !canvasOf(board).dispatchEvent(new MouseEvent("mousedown", { button, cancelable: true }));

  expect([isTaken(0), isTaken(1)]).toStrictEqual([false, true]);
});

test("[WHITEBOARD-2] two fingers move it and change its size, and one that is left moves it on", async () => {
  const board = await viewBoard([SMALL]);
  touch(board, "down", { at: [400, 250], pointerId: 1 });
  touch(board, "down", { at: [500, 250], pointerId: 2 });
  touch(board, "move", { at: [600, 250], pointerId: 2 });
  const pinched = placeOf(board);
  touch(board, "cancel", { at: [600, 250], pointerId: 2 });
  touch(board, "move", { at: [410, 260], pointerId: 1 });

  expect(pinched).toStrictEqual([400, 250, 2]);
  expect(placeOf(board)).toStrictEqual([410, 260, 2]);
});

test("[WHITEBOARD-2] two fingers at one place move it and keep its size", async () => {
  const board = await viewBoard([SMALL]);
  touch(board, "down", { at: [400, 250], pointerId: 1 });
  touch(board, "down", { at: [400, 250], pointerId: 2 });
  touch(board, "move", { at: [420, 250], pointerId: 2 });

  expect(placeOf(board)).toStrictEqual([410, 250, 1]);
});

/** Tells of a pinch on a trackpad as Safari does. */
const pinch = (board: ViewedBoard, ...[type, scale]: ["start" | "change", number]): boolean =>
  !canvasOf(board).dispatchEvent(Object.assign(new MouseEvent(`gesture${type}`, { clientX: 100, clientY: 50, bubbles: true, cancelable: true }), { scale }));

test("[WHITEBOARD-2] a pinch on a trackpad in Safari changes its size around the pointer, and that of the page stays", async () => {
  const board = await viewBoard([SMALL]);
  const isTaken = [pinch(board, "start", 1), pinch(board, "change", 1.5), pinch(board, "change", 2), pinch(board, "start", 1), pinch(board, "change", 0.5)];

  expect([isTaken, placeOf(board)]).toStrictEqual([[true, true, true, true, true], [400, 250, 1]]);
  pinch(board, "change", 1);
  expect(placeOf(board)).toStrictEqual([700, 450, 2]);
});

test("[WHITEBOARD-2] two fingers on a screen are followed once, though Safari tells of a pinch too", async () => {
  const board = await viewBoard([SMALL]);
  touch(board, "down", { at: [400, 250], pointerId: 1 });
  touch(board, "down", { at: [500, 250], pointerId: 2 });
  pinch(board, "start", 1);
  touch(board, "move", { at: [600, 250], pointerId: 2 });
  pinch(board, "change", 2);

  expect(placeOf(board)).toStrictEqual([400, 250, 2]);
});

test.each<[string, KeyboardEventInit, number[]]>([
  ["ArrowLeft", {}, [500, 250, 1]],
  ["ArrowRight", {}, [300, 250, 1]],
  ["ArrowUp", {}, [400, 310, 1]],
  ["ArrowDown", {}, [400, 190, 1]],
  ["ArrowLeft", { shiftKey: true }, [900, 250, 1]],
  ["ArrowRight", { shiftKey: true }, [-100, 250, 1]],
  ["ArrowUp", { shiftKey: true }, [400, 550, 1]],
  ["ArrowDown", { shiftKey: true }, [400, -50, 1]],
  ["+", { shiftKey: true }, [350, 225, 1.5]],
  ["=", {}, [350, 225, 1.5]],
  ["+", { ctrlKey: true }, [350, 225, 1.5]],
  ["=", { metaKey: true }, [350, 225, 1.5]],
  ["-", {}, [425, 262.5, 0.75]],
  ["-", { metaKey: true }, [425, 262.5, 0.75]],
])("[WHITEBOARD-2] %s with %o moves it or changes its size about the middle", async (...[key, how, place]) => {
  const board = await viewBoard([SMALL]);

  expect(pressOn(key, how)).toBe(true);
  expect(placeOf(board)).toStrictEqual(place);
});

test("[WHITEBOARD-2] Ctrl+0 shows it at 100%, and Shift+1 all of it on any keyboard", async () => {
  const board = await viewBoard([SMALL, FAR]);
  pressOn("0", { ctrlKey: true });
  const actual = placeOf(board);
  pressOn("!", { code: "Digit1", shiftKey: true });

  expect(actual).toStrictEqual([-4500, 250, 1]);
  expect(placeOf(board)).toStrictEqual([48, 295.48, 0.09]);
});

test.each<[string, KeyboardEventInit]>([
  ["a", {}],
  ["0", {}],
  ["1", { code: "Digit1" }],
  ["ArrowLeft", { altKey: true }],
  ["ArrowLeft", { metaKey: true }],
])("[WHITEBOARD-2] %s with %o is left to others", async (key, how) => {
  const board = await viewBoard([SMALL]);

  expect(pressOn(key, how)).toBe(false);
  expect(placeOf(board)).toStrictEqual([400, 250, 1]);
});

test("[WHITEBOARD-2] the buttons go from size to size, and say which it is", async () => {
  const board = await viewBoard([SMALL, FAR]);
  const pressed = (name: string): string => {
    buttonIn(board, name).click();
    return buttonIn(board, "actual").textContent;
  };
  const sizes = ["in", "in", "in", "out", "actual", "in", "in", "in", "in", "in", "whole", "out"].map(pressed);

  expect(sizes).toStrictEqual(["10%", "25%", "50%", "25%", "100%", "150%", "200%", "300%", "400%", "400%", "9%", "9%"]);
  expect([...board.element.querySelectorAll("button")].map((button) => button.title)).toStrictEqual(["Zoom out (−)", "Show at 100% (Ctrl+0)", "Zoom in (+)", "Show all (Shift+1)"]);
});

test("[WHITEBOARD-2] what is more than a view away is hidden until it comes near", async () => {
  const board = await viewBoard([SMALL, one("b", "sticky", { at: [2000, 0] }), FAR]);
  const whole = paintedIn(board);
  buttonIn(board, "actual").click();
  const middle = paintedIn(board);
  wheel(board, { deltaX: -2400 });
  const left = paintedIn(board);
  wheel(board, { deltaX: 6000 });

  expect([whole, middle, left, paintedIn(board)]).toStrictEqual(["a b z", "(a) (b) (z)", "(a) b (z)", "(a) (b) z"]);
});

test("[WHITEBOARD-2] at rest the board lies on whole px and is drawn sharp", async () => {
  const board = await viewBoard([SMALL]);
  const { dataset, style } = inside(board.element, ".world");
  const isMoving = (): boolean => "moving" in dataset;
  wheel(board, { deltaX: 0.4, deltaY: -10, ctrlKey: true });
  const moving = [placeOf(board), isMoving()];
  board.timers.advance(149);
  wheel(board, { deltaX: 0, ctrlKey: true });
  board.timers.advance(149);
  const still = isMoving();
  board.timers.advance(1);

  expect([...moving, still]).toStrictEqual([[431.55, 271.03, 1.11], true, true]);
  expect([placeOf(board), isMoving(), Number(style.getPropertyValue("--px")).toFixed(2)]).toStrictEqual([[432, 271, 1.11], false, "0.90"]);
});

test("[WHITEBOARD-2] the dots lie on the board, 14 to 28 px apart, and new ones come between them as it grows", async () => {
  const board = await viewBoard([SMALL]);
  const grid = (): string[] => {
    const { style } = inside(board.element, ".grid");
    return [style.backgroundSize, style.backgroundPosition, style.getPropertyValue("--fresh")];
  };
  const actual = grid();
  buttonIn(board, "in").click();
  const larger = grid();
  buttonIn(board, "in").click();

  expect([actual, larger, grid()]).toStrictEqual([
    ["28px 28px", "393px 243px", "0%"],
    ["42px 42px", "339.5px 214.5px", "50%"],
    ["28px 28px", "293px 193px", "0%"],
  ]);
});

test("[WHITEBOARD-2] a double click shows the element under it as large as it can be read, and beside all of them the whole board", async () => {
  const board = await viewBoard([SMALL, FAR]);
  const doubleClick = (under: Element | null): void => {
    document.elementFromPoint = () => under;
    canvasOf(board).dispatchEvent(new MouseEvent("dblclick", { clientX: 10, clientY: 10, bubbles: true }));
  };
  doubleClick(board.element.querySelector('[data-id="z"] p'));
  const near = placeOf(board);
  doubleClick(canvasOf(board));
  const whole = placeOf(board);
  doubleClick(null);

  expect([near, whole, placeOf(board)]).toStrictEqual([
    [-9400, 250, 1],
    [48, 295.48, 0.09],
    [48, 295.48, 0.09],
  ]);
});

test("[WHITEBOARD-2] a person who looks at one element stays there as the board grows", async () => {
  const board = await viewBoard([SMALL]);
  document.elementFromPoint = () => board.element.querySelector('[data-id="a"]');
  canvasOf(board).dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  await board.edit(inserting(FAR));

  expect(placeOf(board)).toStrictEqual([400, 250, 1]);
});

test("[WHITEBOARD-2] a board that loses all that is on it stays where it is, and says that nothing is there", async () => {
  const board = await viewBoard([SMALL]);
  await board.edit({ op: "delete", root: "elements", ids: ["a"], force: true });

  expect([placeOf(board), inside(board.element, ".note").hidden]).toStrictEqual([[400, 250, 1], false]);
});

test("[WHITEBOARD-2] a move writes nothing to what stays in sight, nor the size that stays the same", async () => {
  const board = await viewBoard([SMALL]);
  const [size, seen] = [buttonIn(board, "actual").firstChild, new MutationObserver(() => {})];
  seen.observe(nodeOf(board, "a"), { attributes: true });
  wheel(board, { deltaX: 5 });

  expect(seen.takeRecords()).toStrictEqual([]);
  expect(buttonIn(board, "actual").firstChild).toBe(size);
});
