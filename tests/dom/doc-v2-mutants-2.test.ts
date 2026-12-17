import { expect, test, vi } from "vitest";
import { agentAt, aloneStoring, seeded, type Typist } from "../support/doc-company.ts";
import { atEnd, fence } from "../support/markdown.ts";

const withSvg = async (svg: string): Promise<{ person: Typist["opened"]; tick: () => Promise<void> }> => {
  const live = await aloneStoring(seeded(21));
  const person = live.people[0]?.opened;
  if (person === undefined) throw new Error("Missing drawing editor.");
  const tick = async (): Promise<void> => {
    await live.rest();
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  };
  await agentAt(live, 600).edit(atEnd(fence("svg", svg)));
  await tick();
  return { person, tick };
};

const svgNodes = ({ element }: Typist["opened"], selector: string): SVGElement[] =>
  [...element.querySelectorAll<SVGElement>(selector)];

const mustFind = ({ element }: Typist["opened"], selector: string): Element => {
  const found = element.querySelector(selector);
  if (found === null) throw new Error(`Missing ${selector}.`);
  return found;
};

const rectOf = ({ left, top, width }: { left: number; top: number; width: number }): DOMRect =>
  new DOMRect(left, top, width, 20);

const editorOf = (person: Typist["opened"]): HTMLInputElement => {
  const input = person.element.querySelector(".label-editor");
  if (!(input instanceof HTMLInputElement)) throw new TypeError("No label editor.");
  return input;
};

const clickLabel = (person: Typist["opened"]): MouseEvent => {
  const label = mustFind(person, ".drawn svg text.label");
  const event = new MouseEvent("click", { bubbles: true, cancelable: true });
  label.dispatchEvent(event);
  return event;
};

const labelTextOf = (person: Typist["opened"]): string | null =>
  person.element.querySelector(".drawn svg text.label")?.textContent ?? null;

test("[DOC-49] drawing scopes xlink:href and url(), leaves hex colors alone, and labels only texts with ids", async () => {
  const svg = [
    '<svg viewBox="0 0 100 60">',
    '<defs><linearGradient id="g"/></defs>',
    '<rect id="solid" fill="#ff0000"/>',
    '<rect class="grad" fill="url(#g)"/>',
    '<use xlink:href="#g"/>',
    '<text x="10" id="title" y="25">Start</text>',
    '<text x="10" y="45">Plain</text>',
    "</svg>",
  ].join("");
  const { person } = await withSvg(svg);
  const scope = String(person.element.querySelector(".drawn svg linearGradient")?.id).replace(/g$/u, "");

  expect(person.element.querySelector(".drawn svg rect.grad")?.getAttribute("fill")).toBe(`url(#${scope}g)`);
  expect(person.element.querySelector(".drawn svg use")?.getAttribute("xlink:href")).toBe(`#${scope}g`);
  expect(person.element.querySelector(".drawn svg rect")?.getAttribute("fill")).toBe("#ff0000");
  expect(person.element.querySelector<SVGElement>(".drawn svg rect")?.dataset.label).toBeUndefined();
  expect(svgNodes(person, ".drawn svg text").map((node) => node.dataset.label)).toStrictEqual(["title", undefined]);
});

test("[DOC-50] label editor sets aria-label, positions from bounds, focuses, selects, and prevents default click", async () => {
  const { person } = await withSvg('<svg viewBox="0 0 100 40"><text x="10" id="title" y="25">Start</text></svg>');
  const drawn = mustFind(person, ".drawn");
  const label = mustFind(person, ".drawn svg text.label");
  vi.spyOn(drawn, "getBoundingClientRect").mockReturnValue(rectOf({ left: 10, top: 15, width: 200 }));
  vi.spyOn(label, "getBoundingClientRect").mockReturnValue(rectOf({ left: 50, top: 40, width: 70 }));
  const click = clickLabel(person);
  const input = editorOf(person);

  expect(click.defaultPrevented).toBe(true);
  expect(input.getAttribute("aria-label")).toBe("Words of title");
  expect([input.style.left, input.style.top, input.style.minWidth]).toStrictEqual(["40px", "25px", "94px"]);
  expect(document.activeElement).toBe(input);
  expect([input.selectionStart, input.selectionEnd]).toStrictEqual([0, 5]);
});

test("[DOC-50] label editor stops keydown propagation, ignores non-exit keys, discards on Escape, skips unchanged Enter, and saves on blur", async () => {
  const { person, tick } = await withSvg('<svg viewBox="0 0 100 40"><text id="title" x="10" y="25">Start</text></svg>');
  const heardKeys = vi.fn<() => void>();
  person.element.addEventListener("keydown", heardKeys);
  clickLabel(person);
  const first = editorOf(person);
  first.value = "Draft";
  first.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
  const stillOpen = first.isConnected;
  first.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await tick();
  const afterEscape = [first.isConnected, labelTextOf(person)];
  clickLabel(person);
  const second = editorOf(person);
  const dispatched = vi.spyOn(person.view, "dispatch");
  second.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  const unchangedCalls = dispatched.mock.calls.length;
  dispatched.mockRestore();
  clickLabel(person);
  const third = editorOf(person);
  third.value = "Blurred";
  third.dispatchEvent(new FocusEvent("blur"));
  await tick();

  expect(heardKeys).not.toHaveBeenCalled();
  expect(stillOpen).toBe(true);
  expect(afterEscape).toStrictEqual([false, "Start"]);
  expect(unchangedCalls).toBe(0);
  expect([third.isConnected, labelTextOf(person)]).toStrictEqual([false, "Blurred"]);
});

test("[DOC-50] clicking non-label SVG elements or non-text-only labeled elements does not open a label editor", async () => {
  const svg = '<svg viewBox="0 0 100 40"><rect x="0" y="0" width="10" height="10"/><text id="" x="10" y="15">Empty</text><text id="nested" x="10" y="30"><tspan>Hi</tspan></text></svg>';
  const { person } = await withSvg(svg);
  const errors = vi.fn<() => void>();
  globalThis.addEventListener("error", errors);
  person.element.querySelector(".drawn svg rect")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  person.element.querySelector(".drawn svg text[data-label=nested]")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  globalThis.removeEventListener("error", errors);

  expect(errors).not.toHaveBeenCalled();
  expect(svgNodes(person, ".label-editor")).toStrictEqual([]);
});
