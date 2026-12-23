import { expect, onTestFinished, test, vi } from "vitest";
import { editing, press } from "../support/doc-editor.ts";

/** What holds the editor, so large that the window alone scrolls. */
const ROOMY = new DOMRect(-10_000, -10_000, 20_000, 20_000);

/** How far the window scrolls down when the caret is drawn from `top` to `bottom` of it, 768 pixels high. */
const scrolledFor = ([top, bottom]: [number, number]): number[] => {
  const scrolled: number[] = [];
  const caret = new DOMRect(100, top, 0, bottom - top);
  vi.spyOn(Range.prototype, "getClientRects").mockReturnValue(Object.assign([caret], { item: () => caret }));
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(ROOMY);
  Object.assign(window, { visualViewport: { width: 1024, height: 768 }, scrollBy: (...[, y]: number[]) => { scrolled.push(Number(y)); } });
  onTestFinished(() => { vi.restoreAllMocks(); });
  press(editing(["We |ship"]), "Enter");
  return scrolled;
};

test.each([
  ["under the bar at the top", [30, 50], -19],
  ["below the bottom", [760, 780], 17],
] as const)("[DOC-1] a person who types %s of the window sees the caret scrolled 5 pixels clear of it", (...[, caret, by]) => {
  expect(scrolledFor([...caret])).toStrictEqual([by]);
});
