import { afterEach, expect, test, vi } from "vitest";
import { attrsOf, box, editing, page, press, selectBlock } from "../support/doc-editor.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

const boxRect = (top: number, bottom: number): DOMRect =>
  ({ top, bottom, left: 40, right: 440, width: 400, height: bottom - top, x: 40, y: top, toJSON: () => ({}) });

const findEl = (root: ParentNode, selector: string): HTMLElement => {
  const el = root.querySelector<HTMLElement>(selector);
  if (el === null) throw new Error(`Missing ${selector}`);
  return el;
};

const nthBlock = (editor: ReturnType<typeof editing>, index: number): HTMLElement => {
  const el = box(editor).children[index];
  if (!(el instanceof HTMLElement)) throw new TypeError(`Missing block ${index}`);
  return el;
};

const origComputedStyle = window.getComputedStyle.bind(window);

const setupDrag = (lines: string[], rects: readonly [number, number][]): { editor: ReturnType<typeof editing>; handle: HTMLElement; blocks: HTMLElement[] } => {
  vi.spyOn(window, "getComputedStyle").mockImplementation((el) => {
    const computed = origComputedStyle(el);
    Object.defineProperty(computed, "paddingLeft", { value: "20px", configurable: true });
    Object.defineProperty(computed, "paddingRight", { value: "30px", configurable: true });
    Object.defineProperty(computed, "fontSize", { value: "16px", configurable: true });
    return computed;
  });
  const editor = editing(lines);
  vi.spyOn(box(editor), "getBoundingClientRect").mockReturnValue(boxRect(100, 300));
  const blocks = rects.map(([top, bottom], index) => {
    const el = nthBlock(editor, index);
    vi.spyOn(el, "getBoundingClientRect").mockReturnValue(boxRect(top, bottom));
    return el;
  });
  if (typeof document.elementFromPoint !== "function") Object.defineProperty(document, "elementFromPoint", { value: () => null, writable: true, configurable: true });
  vi.spyOn(document, "elementFromPoint").mockImplementation((_x, y) => blocks[rects.findIndex(([top, bottom]) => y >= top && y <= bottom)] ?? null);
  const handle = findEl(editor.element, ".handle");
  handle.setPointerCapture = () => {};
  return { editor, handle, blocks };
};

const delay = (): Promise<void> => new Promise((finish) => { setTimeout(finish, 0); });

test("[DOC-76] selectBlock preserves caret inside block and selects adjacent blocks at exact boundaries", async () => {
  const { editor, handle, blocks } = setupDrag(["ab|", "cd"], [[100, 130], [140, 170]]);
  blocks[0]?.dispatchEvent(new MouseEvent("mousemove", { clientY: 110, bubbles: true }));
  handle.dispatchEvent(new PointerEvent("pointerdown", { button: 0, clientX: 50, clientY: 110, cancelable: true }));
  handle.dispatchEvent(new PointerEvent("pointerup", { button: 0 }));
  await delay();
  const keptCaret = page(editor);

  const divs = setupDrag(["---", "---", "a|"], [[100, 120], [130, 150], [160, 190]]);
  selectBlock(divs.editor, 1);
  divs.blocks[0]?.dispatchEvent(new MouseEvent("mousemove", { clientY: 110, bubbles: true }));
  divs.handle.dispatchEvent(new PointerEvent("pointerdown", { button: 0, clientX: 50, clientY: 110, cancelable: true }));
  divs.handle.dispatchEvent(new PointerEvent("pointerup", { button: 0 }));
  await delay();
  const selectedFirst = divs.editor.view.state.selection.from;
  selectBlock(divs.editor, 1);
  divs.blocks[2]?.dispatchEvent(new MouseEvent("mousemove", { clientY: 170, bubbles: true }));
  divs.handle.dispatchEvent(new PointerEvent("pointerdown", { button: 0, clientX: 50, clientY: 170, cancelable: true }));
  divs.handle.dispatchEvent(new PointerEvent("pointerup", { button: 0 }));
  await delay();

  expect([keptCaret, selectedFirst, page(divs.editor)]).toStrictEqual([["ab|", "cd"], 0, ["---", "---", "|a"]]);
});

test("[DOC-76] drag computes drop line geometry, respects slack, nests under holders, skips hidden toggle rows, and focuses on drop", async () => {
  vi.spyOn(window, "scrollY", "get").mockReturnValue(10);
  vi.spyOn(window, "scrollX", "get").mockReturnValue(5);
  const { editor, handle, blocks } = setupDrag(["- a|", "v t", "  hid", "- b"], [[100, 140], [150, 190], [190, 210], [210, 250]]);
  const capture = vi.spyOn(handle, "setPointerCapture");
  const added = vi.spyOn(handle, "addEventListener");
  const removed = vi.spyOn(handle, "removeEventListener");
  blocks[3]?.dispatchEvent(new MouseEvent("mousemove", { clientY: 220, bubbles: true }));
  handle.dispatchEvent(new PointerEvent("pointerdown", { button: 0, pointerId: 7, clientX: 60, clientY: 220, cancelable: true }));
  const dropLine = findEl(editor.element, ".drop");
  const initialHidden = dropLine.hidden;
  handle.dispatchEvent(new PointerEvent("pointermove", { clientX: 63, clientY: 220 }));
  const underSlack = dropLine.hidden;
  handle.dispatchEvent(new PointerEvent("pointermove", { clientX: 65, clientY: 220 }));
  const atExactSlack = dropLine.hidden;
  handle.dispatchEvent(new PointerEvent("pointermove", { clientX: 65, clientY: 120 }));
  const atMidpoint = [dropLine.hidden, dropLine.style.top, dropLine.style.left, dropLine.style.width];
  handle.dispatchEvent(new PointerEvent("pointermove", { clientX: 86, clientY: 145 }));
  const nested = [dropLine.style.top, dropLine.style.left, dropLine.style.width];
  handle.dispatchEvent(new PointerEvent("pointermove", { clientX: 60, clientY: 220 }));
  const afterBackToOrigin = [dropLine.hidden, dropLine.style.top];
  box(editor).blur();
  handle.dispatchEvent(new PointerEvent("pointermove", { clientX: 86, clientY: 145 }));
  handle.dispatchEvent(new PointerEvent("pointerup", { button: 0 }));
  await delay();

  expect([initialHidden, underSlack, atExactSlack, atMidpoint, nested, afterBackToOrigin]).toStrictEqual([true, true, false, [false, "160px", "65px", "350px"], ["160px", "91px", "324px"], [false, "220px"]]);
  expect([editor.element.querySelector(".drop"), document.activeElement === box(editor), page(editor)]).toStrictEqual([null, true, ["- a", "  - |b", "v t", "  hid"]]);
  expect(capture).toHaveBeenCalledWith(7);
  expect(added).toHaveBeenCalledWith("pointerup", expect.any(Function), { once: true });
  expect(added).toHaveBeenCalledWith("pointercancel", expect.any(Function), { once: true });
  expect(removed).toHaveBeenCalledWith("pointermove", expect.any(Function));
});

test("[DOC-76] drag handles top/bottom drops on 3 blocks, scroll edges, cancel, and empty visible rows", async () => {
  vi.spyOn(window, "innerHeight", "get").mockReturnValue(400);
  const scrolled = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
  const { editor, handle, blocks } = setupDrag(["a|", "b", "c"], [[100, 140], [150, 190], [200, 240]]);
  blocks[0]?.dispatchEvent(new MouseEvent("mousemove", { clientY: 110, bubbles: true }));
  handle.dispatchEvent(new PointerEvent("pointerdown", { button: 0, clientX: 60, clientY: 110, cancelable: true }));
  handle.dispatchEvent(new PointerEvent("pointermove", { clientX: 60, clientY: 48 }));
  handle.dispatchEvent(new PointerEvent("pointermove", { clientX: 60, clientY: 352 }));
  const noEdgeScroll = scrolled.mock.calls.length;
  handle.dispatchEvent(new PointerEvent("pointermove", { clientX: 60, clientY: 47 }));
  handle.dispatchEvent(new PointerEvent("pointermove", { clientX: 60, clientY: 353 }));
  const dropLine = findEl(editor.element, ".drop");
  const bottomTop = dropLine.style.top;
  handle.dispatchEvent(new PointerEvent("pointermove", { clientX: 60, clientY: 90 }));
  const topTop = dropLine.style.top;
  blocks.forEach((b) => { b.dataset.hidden = "true"; });
  handle.dispatchEvent(new PointerEvent("pointermove", { clientX: 60, clientY: 150 }));
  const hiddenWhenNoRows = dropLine.hidden;
  blocks.forEach((b) => { delete b.dataset.hidden; });
  handle.dispatchEvent(new PointerEvent("pointermove", { clientX: 60, clientY: 260 }));
  handle.dispatchEvent(new PointerEvent("pointerup", { button: 0 }));
  await delay();

  expect([noEdgeScroll, scrolled.mock.calls, bottomTop, topTop, hiddenWhenNoRows, page(editor)]).toStrictEqual([0, [[0, -12], [0, 12]], "240px", "100px", true, ["b", "c", "a|"]]);

  const indented = setupDrag(["- a", "  - b", "c|"], [[100, 140], [150, 190], [200, 240]]);
  indented.blocks[2]?.dispatchEvent(new MouseEvent("mousemove", { clientY: 210, bubbles: true }));
  indented.handle.dispatchEvent(new PointerEvent("pointerdown", { button: 0, clientX: 60, clientY: 210, cancelable: true }));
  indented.handle.dispatchEvent(new PointerEvent("pointermove", { clientX: 60, clientY: 155 }));
  const clampedToLeast = findEl(indented.editor.element, ".drop").style.left;
  indented.handle.dispatchEvent(new PointerEvent("pointercancel"));
  await delay();
  expect(clampedToLeast).toBe("86px");
});

test("[DOC-9] [DOC-12] [DOC-16] block menu renders headings group, kind/alignment pressed states, divider menu, and dismisses cleanly", () => {
  const heading = editing(["## |a", "b"]);
  press(heading, "Ctrl-/");
  const menu = findEl(heading.element, "[role=dialog][aria-label=Block]");
  const headingsGroup = findEl(menu, ".tools.headings");
  const headingLabels = [...headingsGroup.querySelectorAll("button")].map((b) => b.getAttribute("aria-label"));
  const firstHeadingChildren = headingsGroup.children[0]?.children.length;
  const headingOnesCount = menu.querySelectorAll("[aria-label='Heading 1']").length;
  const menuChildOrder = [menu.children[0]?.getAttribute("aria-label"), menu.children[1]?.className, menu.children[2]?.getAttribute("aria-label")];
  const noStrayTextNodes = menu.childNodes.length === menu.children.length;
  const alignGroupClass = findEl(menu, "[aria-label='Align left']").parentElement?.className;
  const kindPressed = ["Heading 2", "Heading 1", "Text"].map((label) => findEl(menu, `[aria-label="${label}"]`).getAttribute("aria-pressed"));
  const alignPressed = ["Align left", "Align centre"].map((label) => findEl(menu, `[aria-label="${label}"]`).getAttribute("aria-pressed"));
  const focusedInMenu = menu.contains(document.activeElement);
  const hasStartOnHeading = menu.querySelector("input") !== null;
  findEl(menu, "[aria-label='Align centre']").click();
  const afterClick = [menu.hidden, document.activeElement === box(heading)];
  press(heading, "Ctrl-/");
  const alignAfterCentre = ["Align left", "Align centre"].map((label) => findEl(menu, `[aria-label="${label}"]`).getAttribute("aria-pressed"));
  menu.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  const afterEsc = [menu.hidden, document.activeElement === box(heading)];
  press(heading, "Ctrl-/");
  document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  const afterOutside = menu.hidden;

  const divider = editing(["---", "a|"]);
  selectBlock(divider, 0);
  press(divider, "Ctrl-/");
  const divMenu = findEl(divider.element, "[role=dialog][aria-label=Block]");
  const divButtons = [...divMenu.querySelectorAll("button")].map((b) => b.getAttribute("aria-label"));

  expect([headingLabels.length, firstHeadingChildren, headingOnesCount, menuChildOrder, noStrayTextNodes, alignGroupClass, kindPressed, alignPressed, focusedInMenu, hasStartOnHeading]).toStrictEqual([6, 1, 1, ["Text", "tools headings", "Bulleted list"], true, "tools", ["true", "false", "false"], ["true", "false"], true, false]);
  expect([afterClick, alignAfterCentre, afterEsc, afterOutside, divButtons]).toStrictEqual([[true, true], ["false", "true"], [true, true], true, ["Move up", "Move down", "Duplicate", "Delete"]]);
});

const startInput = (menu: HTMLElement): HTMLInputElement => {
  const input = menu.querySelector<HTMLInputElement>("input");
  if (input === null) throw new Error("Missing start input");
  return input;
};

test("[DOC-14] block menu numbered list start input validates values and displays existing start", () => {
  const editor = editing(["1. |a"]);
  press(editor, "Ctrl-/");
  const menu = findEl(editor.element, "[role=dialog][aria-label=Block]");
  const label = findEl(menu, "label.start");
  const input = startInput(menu);
  const attrs = [input.getAttribute("type"), input.getAttribute("min"), input.getAttribute("max"), input.getAttribute("aria-label"), input.value, label.textContent];
  input.value = "5";
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
  const ignoredKey = menu.hidden;
  input.value = "";
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  const ignoredEmpty = menu.hidden;
  input.value = "-1";
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  const ignoredInvalid = menu.hidden;
  input.value = "5";
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  press(editor, "Ctrl-/");
  const reopenedValue = menu.querySelector<HTMLInputElement>("input")?.value;

  expect([attrs, ignoredKey, ignoredEmpty, ignoredInvalid, attrsOf(editor, 0).start, reopenedValue]).toStrictEqual([["number", "0", "999999", "First number", "1", "Start at"], false, false, false, 5, "5"]);
});
