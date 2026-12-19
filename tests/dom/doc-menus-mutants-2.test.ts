import { TextSelection } from "prosemirror-state";
import { afterEach, expect, test, vi } from "vitest";
import { box, editing, mounted, page, press, reset } from "../support/doc-editor.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

const rect = ({ top, bottom, left = 50, width = 100 }: { top: number; bottom: number; left?: number; width?: number }): DOMRect =>
  ({ top, bottom, left, right: left + width, width, height: bottom - top, x: left, y: top, toJSON: () => ({}) });

const must = (root: ParentNode, selector: string): HTMLElement => {
  const found = root.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`Missing "${selector}".`);
  return found;
};

const childAt = (parent: Element, index: number): Element => {
  const found = parent.children[index];
  if (found === undefined) throw new Error(`Missing child ${index}.`);
  return found;
};

const stubTouch = (isCoarse: () => boolean): void => {
  const base = window.matchMedia.bind(window);
  vi.spyOn(window, "matchMedia").mockImplementation((query) => {
    const list = base(query);
    Object.defineProperty(list, "matches", { value: isCoarse() && query === "(pointer: coarse)", configurable: true });
    return list;
  });
};

const stubStyle = (): void => {
  const base = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((element) => {
    const style = base(element);
    Object.defineProperty(style, "lineHeight", { value: "32px", configurable: true });
    Object.defineProperty(style, "paddingTop", { value: "6px", configurable: true });
    return style;
  });
};

const stubPoint = (entries: readonly [number, number, Element][]): void => {
  if (typeof document.elementFromPoint !== "function") Object.defineProperty(document, "elementFromPoint", { value: () => null, writable: true, configurable: true });
  vi.spyOn(document, "elementFromPoint").mockImplementation((x, y) => entries.find(([px, py]) => px === x && py === y)?.[2] ?? null);
};

const stubCoords = (view: ReturnType<typeof editing>["view"], pair: readonly [{ top: number; bottom: number; left: number; right: number }, { top: number; bottom: number; left: number; right: number }]): void => {
  vi.spyOn(view, "coordsAtPos").mockImplementation((_pos, side) => (side === 1 ? pair[0] : pair[1]));
};

const keyOn = (target: EventTarget, key: string): boolean => {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event.defaultPrevented;
};

const stepOn = (target: EventTarget, key: string): [boolean, string | null] => [keyOn(target, key), document.activeElement?.getAttribute("aria-label") ?? null];

const waitTick = (): Promise<void> => new Promise((resolve) => { setTimeout(resolve, 0); });

test("[DOC-76] block handle follows pointer, computes exact position, clamps left, and hides outside editor", () => {
  stubTouch(() => false);
  stubStyle();
  vi.spyOn(window, "scrollY", "get").mockReturnValue(10);
  vi.spyOn(window, "scrollX", "get").mockReturnValue(5);
  const editor = editing(["a|", "b"]);
  const [first, second] = [childAt(box(editor), 0), childAt(box(editor), 1)];
  vi.spyOn(box(editor), "getBoundingClientRect").mockReturnValue(rect({ top: 100, bottom: 200, left: 40, width: 200 }));
  const firstRect = vi.spyOn(first, "getBoundingClientRect").mockReturnValue(rect({ top: 100, bottom: 132, left: 60 }));
  vi.spyOn(second, "getBoundingClientRect").mockReturnValue(rect({ top: 140, bottom: 172, left: 10 }));
  stubPoint([[140, 110, first], [140, 150, second]]);
  const handle = must(editor.element, ".handle");
  first.dispatchEvent(new MouseEvent("mousemove", { clientY: 110, bubbles: true }));
  const atFirst = [handle.hidden, handle.style.top, handle.style.left];
  firstRect.mockReturnValue(rect({ top: 999, bottom: 1031, left: 60 }));
  first.dispatchEvent(new MouseEvent("mousemove", { clientY: 110, bubbles: true }));
  const unchangedSame = handle.style.top;
  first.dispatchEvent(new MouseEvent("mousemove", { clientY: 999, bubbles: true }));
  window.dispatchEvent(new MouseEvent("mousemove", { clientY: 110 }));
  handle.dispatchEvent(new MouseEvent("mousemove", { clientY: 110, bubbles: true }));
  const stillShown = handle.hidden;
  document.body.dispatchEvent(new MouseEvent("mousemove", { clientY: 150, bubbles: true }));
  const atSecond = [handle.hidden, handle.style.left];
  const outside = document.createElement("div");
  document.body.append(outside);
  outside.dispatchEvent(new MouseEvent("mousemove", { clientY: 150, bubbles: true }));
  outside.remove();

  expect([atFirst, unchangedSame, stillShown, atSecond, handle.hidden]).toStrictEqual([[false, "120px", "39px"], "120px", false, [false, "0px"], true]);
});

test("[DOC-76] block handle ignores pointer on read-only or touch editors and follows caret on touch", () => {
  let coarse = false;
  stubTouch(() => coarse);
  stubStyle();
  const reader = mounted({ access: "read" });
  reset(reader);
  const first = childAt(box(reader), 0);
  stubPoint([[0, 10, first]]);
  first.dispatchEvent(new MouseEvent("mousemove", { clientY: 10, bubbles: true }));
  const readerHidden = must(reader.element, ".handle").hidden;

  coarse = true;
  const editor = editing(["a|", "b"]);
  const handle = must(editor.element, ".handle");
  box(editor).blur();
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, 1)));
  const hiddenOnBlur = handle.hidden;
  childAt(box(editor), 1).dispatchEvent(new MouseEvent("mousemove", { clientY: 10, bubbles: true }));
  const touchMouseHidden = handle.hidden;
  box(editor).focus();
  vi.spyOn(box(editor), "getBoundingClientRect").mockReturnValue(rect({ top: 10, bottom: 200, left: 40 }));
  vi.spyOn(childAt(box(editor), 1), "getBoundingClientRect").mockReturnValue(rect({ top: 140, bottom: 172, left: 40 }));
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, 4)));
  const shownOnCaret = [handle.hidden, handle.style.top];
  box(reader).focus();
  reader.view.dispatch(reader.view.state.tr.setSelection(TextSelection.create(reader.view.state.doc, 1)));

  expect([readerHidden, touchMouseHidden, shownOnCaret, hiddenOnBlur, must(reader.element, ".handle").hidden]).toStrictEqual([true, true, [false, "150px"], true, true]);
});

test("[DOC-76] block handle press opens menu on click, hides on drag, ignores right-click, and cleans up on close", async () => {
  stubTouch(() => false);
  const editor = editing(["|a", "b"]);
  const [first, second] = [childAt(box(editor), 0), childAt(box(editor), 1)];
  vi.spyOn(box(editor), "getBoundingClientRect").mockReturnValue(rect({ top: 100, bottom: 200, left: 40, width: 200 }));
  vi.spyOn(first, "getBoundingClientRect").mockReturnValue(rect({ top: 100, bottom: 130, left: 40 }));
  vi.spyOn(second, "getBoundingClientRect").mockReturnValue(rect({ top: 140, bottom: 170, left: 40 }));
  stubPoint([[140, 110, first], [140, 150, second]]);
  const handle = must(editor.element, ".handle");
  handle.setPointerCapture = () => {};
  const beforeHover = new PointerEvent("pointerdown", { button: 0, cancelable: true });
  handle.dispatchEvent(beforeHover);
  second.dispatchEvent(new MouseEvent("mousemove", { clientY: 150, bubbles: true }));
  const rightClick = new PointerEvent("pointerdown", { button: 2, cancelable: true });
  handle.dispatchEvent(rightClick);
  const leftClick = new PointerEvent("pointerdown", { button: 0, clientX: 50, clientY: 150, cancelable: true });
  handle.dispatchEvent(leftClick);
  handle.dispatchEvent(new PointerEvent("pointerup", { button: 0 }));
  await waitTick();
  const menu = must(editor.element, "[role=dialog][aria-label=Block]");
  const openedByClick = [menu.hidden, menu.style.top, page(editor)];
  menu.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

  first.dispatchEvent(new MouseEvent("mousemove", { clientY: 110, bubbles: true }));
  handle.dispatchEvent(new PointerEvent("pointerdown", { button: 0, clientX: 50, clientY: 110, cancelable: true }));
  handle.dispatchEvent(new PointerEvent("pointermove", { clientX: 50, clientY: 180 }));
  handle.dispatchEvent(new PointerEvent("pointercancel"));
  await waitTick();
  const afterCancelDrag = [handle.hidden, menu.hidden, page(editor)];
  expect([press(editor, "/"), press(editor, "Meta-/")]).toStrictEqual([false, true]);
  const openedByMeta = menu.hidden;
  const winRemoved = vi.spyOn(window, "removeEventListener");
  editor.view.destroy();

  expect([beforeHover.defaultPrevented, rightClick.defaultPrevented, leftClick.defaultPrevented, openedByClick, afterCancelDrag, openedByMeta, editor.element.querySelector(".handle"), editor.element.querySelector("[role=dialog][aria-label=Block]")]).toStrictEqual([false, false, true, [false, "178px", ["a", "|b"]], [true, true, ["|a", "b"]], false, null, null]);
  expect(winRemoved).toHaveBeenCalledWith("mousemove", expect.any(Function));
  expect(winRemoved).toHaveBeenCalledWith("pointerdown", expect.any(Function));
});

test("[DOC-76] an editor that closes stops listening for presses outside its menus", () => {
  const added = vi.spyOn(window, "addEventListener");
  const removed = vi.spyOn(window, "removeEventListener");
  editing(["|a"]).close();
  const listeners = ({ mock }: typeof added): unknown[] => mock.calls.filter(([type]) => type === "pointerdown").map(([, listener]) => listener);

  expect(listeners(removed)).toStrictEqual(expect.arrayContaining(listeners(added)));
});

test("[DOC-2] [DOC-14] floating keyboard navigation wraps visible buttons, handles Home/End, and respects inputs", () => {
  const editor = editing(["|ab|"]);
  const toolbar = must(editor.element, "[role=toolbar][aria-label=Style]");
  press(editor, "Alt-F10");
  const steps = ["ArrowRight", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowLeft", "ArrowRight", "End", "Home", "a"].map((key) => stepOn(toolbar, key));

  const list = must(editor.element, "#slash-list");
  expect(() => { keyOn(list, "ArrowRight"); }).not.toThrow();
  const btnDown = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
  must(toolbar, "button").dispatchEvent(btnDown);
  expect([toolbar.className, btnDown.defaultPrevented, steps]).toStrictEqual(["floating", true, [[true, "Italic"], [true, "Underline"], [true, "Italic"], [true, "Bold"], [true, "Link"], [true, "Bold"], [true, "Link"], [true, "Bold"], [false, "Bold"]]]);

  const ordered = editing(["1. |a"]);
  press(ordered, "Ctrl-/");
  const menu = must(ordered.element, "[role=dialog][aria-label=Block]");
  const input = must(menu, "input");
  const inputDown = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
  input.dispatchEvent(inputDown);
  input.focus();
  const keptOnRight = [keyOn(menu, "ArrowRight"), document.activeElement === input];
  const leftOnDown = [keyOn(menu, "ArrowDown"), document.activeElement === input];
  input.focus();
  const leftOnUp = [keyOn(menu, "ArrowUp"), document.activeElement === input];

  expect([inputDown.defaultPrevented, keptOnRight, leftOnDown, leftOnUp]).toStrictEqual([false, [false, true], [true, false], [true, false]]);
});

const bubbleSetup = (isCoarse: () => boolean): { editor: ReturnType<typeof editing>; toolbar: HTMLElement; nudge: (to: number) => [string, string] } => {
  stubTouch(isCoarse);
  const editor = editing(["|ab| c"]);
  const toolbar = must(editor.element, "[role=toolbar][aria-label=Style]");
  vi.spyOn(toolbar, "getBoundingClientRect").mockReturnValue(rect({ top: 0, bottom: 40 }));
  const nudge = (to: number): [string, string] => {
    editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, 1, to)));
    return [toolbar.style.top, toolbar.style.left];
  };
  return { editor, toolbar, nudge };
};

test("[DOC-2] floating placement flips at exact gap boundaries above and below", () => {
  let height = 800;
  vi.spyOn(window, "innerHeight", "get").mockImplementation(() => height);
  let coarse = false;
  const { editor, nudge } = bubbleSetup(() => coarse);
  const coords = vi.spyOn(editor.view, "coordsAtPos");

  coords.mockReturnValue({ top: 56, bottom: 76, left: 50, right: 80 });
  const exactAbove = nudge(2)[0];
  coords.mockReturnValue({ top: 55, bottom: 75, left: 50, right: 80 });
  const flippedBelow = nudge(3)[0];
  coarse = true;
  coords.mockReturnValue({ top: 750, bottom: 770, left: 50, right: 80 });
  const flippedAbove = nudge(2)[0];
  height = 100;
  coords.mockReturnValue({ top: 56, bottom: 76, left: 50, right: 80 });
  const exactFlipAbove = nudge(3)[0];
  height = 60;
  coords.mockReturnValue({ top: 20, bottom: 40, left: 50, right: 80 });
  const stayedBelow = nudge(2)[0];
  height = 200;
  coords.mockReturnValue({ top: 120, bottom: 144, left: 50, right: 80 });
  const exactBelowFits = nudge(3)[0];
  coords.mockReturnValue({ top: 120, bottom: 145, left: 50, right: 80 });
  const onePxOverFlips = nudge(2)[0];

  expect([exactAbove, flippedBelow, flippedAbove, exactFlipAbove, stayedBelow, exactBelowFits, onePxOverFlips]).toStrictEqual(["8px", "83px", "702px", "8px", "48px", "152px", "72px"]);
});

test("[DOC-2] floating rectBetween uses min left on one line, clamps right edge, adds scroll, and cleans up on destroy", () => {
  vi.spyOn(window, "innerHeight", "get").mockReturnValue(800);
  let width = 800;
  let sx = 0;
  let sy = 0;
  vi.spyOn(document.documentElement, "clientWidth", "get").mockImplementation(() => width);
  vi.spyOn(window, "scrollX", "get").mockImplementation(() => sx);
  vi.spyOn(window, "scrollY", "get").mockImplementation(() => sy);
  let coarse = false;
  const { editor, nudge } = bubbleSetup(() => coarse);

  stubCoords(editor.view, [{ top: 200, bottom: 220, left: 80, right: 90 }, { top: 200, bottom: 220, left: 30, right: 40 }]);
  const sameLine = nudge(3);
  stubCoords(editor.view, [{ top: 100, bottom: 120, left: 80, right: 90 }, { top: 140, bottom: 160, left: 30, right: 40 }]);
  const multiAbove = nudge(2);
  coarse = true;
  const multiBelow = nudge(3);
  width = 200;
  sx = 12;
  sy = 20;
  stubCoords(editor.view, [{ top: 100, bottom: 120, left: 180, right: 190 }, { top: 100, bottom: 120, left: 180, right: 190 }]);
  const clampedScrolled = nudge(2);
  const removed = vi.spyOn(document, "removeEventListener");
  const boxRemoved = vi.spyOn(box(editor), "removeEventListener");
  editor.view.destroy();

  expect([sameLine, multiAbove, multiBelow, clampedScrolled, editor.element.querySelector("[role=toolbar]")]).toStrictEqual([["152px", "30px"], ["52px", "80px"], ["168px", "80px"], ["148px", "104px"], null]);
  expect(removed).toHaveBeenCalledWith("pointerup", expect.any(Function));
  expect(removed).toHaveBeenCalledWith("pointercancel", expect.any(Function));
  expect(boxRemoved).toHaveBeenCalledWith("keydown", expect.any(Function));
});
