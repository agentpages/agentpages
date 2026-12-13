import { expect, test, vi } from "vitest";
import { click, editFromCorner, lieUnder, LINE, NOTE, pressInField, savesOf, type } from "../support/board-hands.ts";
import { inside } from "../support/opened-view.ts";
import { canvasOf, nodeOf, one, pressOn, toldIn, type ViewedBoard, wheel } from "../support/whiteboard-view.ts";

const typingBox = (board: ViewedBoard): HTMLElement => inside(board.element, ".typing");
const textareaIn = (board: ViewedBoard): HTMLTextAreaElement => {
  const el = inside(board.element, ".typing textarea");
  if (!(el instanceof HTMLTextAreaElement)) throw new TypeError("Expected textarea");
  return el;
};
const copyIn = (board: ViewedBoard): HTMLElement => inside(board.element, ".typing p");
const openTyping = (board: ViewedBoard, { id, at }: { id: string; at: [number, number] }): void => {
  lieUnder(board, id);
  click(board, at);
  pressOn("Enter");
};

test("[BOARD-20] [BOARD-22] the typing field starts hidden with its labels, ignores closed input, and focuses and selects on open", async () => {
  const board = await editFromCorner([one("a", "sticky", { at: [40, 60], size: [200, 100], fill: "blue", text: "One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen" })]);
  const box = typingBox(board);
  const field = textareaIn(board);
  const initial = [box.className, box.getAttribute("hidden"), box.style.transform.includes("NaN"), field.className, field.getAttribute("aria-label"), field.getAttribute("rows")];
  field.value = "Ghost";
  field.dispatchEvent(new Event("input", { bubbles: true }));
  const focus = vi.spyOn(field, "focus");
  const select = vi.spyOn(field, "select");
  lieUnder(board, "a");
  click(board, [100, 100]);
  pressOn("Enter");
  const openState = [box.className, box.dataset.fill, box.style.width, box.style.height, box.hidden, Object.hasOwn(nodeOf(board, "a").dataset, "typed"), copyIn(board).textContent.endsWith("\u200B"), field.style.fontSize !== "", field.style.width !== "", field.style.height !== ""];
  wheel(board, { deltaX: 20, deltaY: 10 });
  wheel(board, { deltaY: -100, ctrlKey: true, clientX: 0, clientY: 0 });
  const moved = box.style.transform;
  pressInField(board, "Escape");
  await board.pass();

  expect(initial).toStrictEqual(["typing", "", false, "field", "Words", "1"]);
  expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  expect(select).toHaveBeenCalled();
  expect(openState).toStrictEqual(["typing sticky", "blue", "200px", "100px", false, true, true, true, true, true]);
  expect(moved).toBe("translate(25.425px, 63.5625px) scale(1.27125)");
  expect([box.hidden, Object.hasOwn(nodeOf(board, "a").dataset, "typed"), savesOf(board)]).toStrictEqual([true, false, 0]);
});

test("[BOARD-20] typing stops keys and clicks from reaching the board, ignores composing Escape, and saves on blur", async () => {
  const board = await editFromCorner([NOTE]);
  const [box, field] = [typingBox(board), textareaIn(board)];
  openTyping(board, { id: "a", at: [100, 50] });
  field.dispatchEvent(new KeyboardEvent("keydown", { key: "s", bubbles: true, cancelable: true }));
  field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", isComposing: true, bubbles: true, cancelable: true }));
  box.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true }));
  box.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
  const stayed = [box.hidden, canvasOf(board).dataset.tool, toldIn(board).length];
  type(board, "Blurred");
  field.dispatchEvent(new FocusEvent("blur"));
  await board.pass();

  expect(stayed).toStrictEqual([false, "select", 1]);
  expect([box.hidden, toldIn(board), savesOf(board)]).toStrictEqual([true, ["Note: Blurred"], 1]);
});

test("[WHITEBOARD-4] [BOARD-20] typing on a line centers its field at the midpoint without inheriting a box font size", async () => {
  const board = await editFromCorner([
    one("a", "sticky", { at: [0, 0], size: [100, 100], text: "Long words that shrink the font size inside a small sticky note box" }),
    one("b", "sticky", { at: [300, 0], size: [100, 100], text: "B" }),
    LINE,
  ]);
  const [box, field] = [typingBox(board), textareaIn(board)];
  openTyping(board, { id: "a", at: [50, 50] });
  pressInField(board, "Escape");
  openTyping(board, { id: "l", at: [200, 50] });
  const copy = copyIn(board);
  const onLine = [box.className, box.style.width, box.style.height, box.style.transform, copy.textContent, field.dataset.align, field.style.fontSize, field.style.width, field.style.height];
  type(board, "Link");
  pressInField(board, "Escape");
  await board.pass();

  expect(onLine).toStrictEqual(["typing line", "0px", "0px", "translate(200px, 50px) scale(1)", "\u200B", "center", "", `${String(copy.offsetWidth + 1)}px`, `${String(copy.offsetHeight)}px`]);
  expect(nodeOf(board, "l").textContent).toBe("Link");
});

test("[BOARD-20] [BOARD-22] a text element grows with its words without shrinking its font, while a picture does not open for typing", async () => {
  const board = await editFromCorner([
    one("t", "text", { at: [0, 0], size: [120, 20], text: "Hi" }),
    one("p", "picture", { at: [200, 0], size: [100, 100], file: "img" }),
  ], { files: ["img"] });
  lieUnder(board, "p");
  click(board, [250, 50]);
  pressOn("Enter");
  const pictureHidden = typingBox(board).hidden;
  lieUnder(board, "t");
  click(board, [40, 10]);
  pressOn("Enter");
  const field = textareaIn(board);
  const align = field.dataset.align;
  type(board, "First line\nSecond line\nThird line\nFourth line");
  const fontSize = field.style.fontSize;
  pressInField(board, "Escape");
  await board.pass();

  expect([pictureHidden, align, fontSize]).toStrictEqual([true, "left", "20px"]);
  expect(nodeOf(board, "t").style.height).not.toBe("20px");
});

test("[BOARD-20] a new text left blank is unmade, while one cleared after saving or edited blank is deleted and undoable", async () => {
  const board = await editFromCorner([NOTE, one("t", "text", { at: [0, 200], size: [120, 24], text: "Old" })]);
  pressOn("t");
  click(board, [300, 200]);
  pressInField(board, "Escape");
  await board.pass();
  const afterUnmade = toldIn(board);

  pressOn("t");
  click(board, [300, 200]);
  type(board, "Kept");
  await board.pass(1000);
  type(board, "");
  pressInField(board, "Escape");
  await board.pass();
  const afterClearedNew = toldIn(board);
  pressOn("z", { metaKey: true });
  pressOn("z", { metaKey: true });
  const afterUndoNew = toldIn(board);

  lieUnder(board, "t");
  click(board, [40, 210]);
  pressOn("Enter");
  type(board, "  ");
  pressInField(board, "Escape");
  await board.pass();
  const afterDeletedOld = toldIn(board);
  pressOn("z", { metaKey: true });
  pressOn("z", { metaKey: true });

  lieUnder(board, "a");
  click(board, [40, 40]);
  pressOn("Enter");
  type(board, "");
  pressInField(board, "Escape");
  await board.pass();

  expect(afterUnmade).toStrictEqual(["Note: Plan", "Text: Old"]);
  expect(afterClearedNew).toStrictEqual(["Note: Plan", "Text: Old"]);
  expect(afterUndoNew).toStrictEqual(["Note: Plan", "Text: Old", "Text: Kept"]);
  expect(afterDeletedOld).toStrictEqual(["Note: Plan", "Text: Kept"]);
  expect(toldIn(board)).toStrictEqual(["Note", "Text: Old", "Text: Kept"]);
});

test("[BOARD-34] [BOARD-20] typing closes when another person deletes the element being typed in", async () => {
  const board = await editFromCorner([NOTE]);
  openTyping(board, { id: "a", at: [50, 50] });
  const wasOpen = typingBox(board).hidden;
  await board.edit({ op: "delete", root: "elements", ids: ["a"], force: true });

  expect([wasOpen, typingBox(board).hidden]).toStrictEqual([false, true]);
});
