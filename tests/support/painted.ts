import { onTestFinished, vi } from "vitest";
import { showPictures } from "./pictures.ts";

/** What a browser computes of a style that nobody set, where jsdom says nothing. */
const UNSET: Record<string, string> = {
  opacity: "1",
  mixBlendMode: "normal",
  filter: "none",
  transform: "none",
  backgroundImage: "none",
  backgroundSize: "auto",
  left: "auto",
  top: "auto",
  right: "auto",
  bottom: "auto",
  marginTop: "0px",
  marginRight: "0px",
  marginBottom: "0px",
  marginLeft: "0px",
  paddingLeft: "0px",
  borderTopWidth: "0px",
  borderRightWidth: "0px",
  borderBottomWidth: "0px",
  borderLeftWidth: "0px",
  fill: "rgb(0, 0, 0)",
  fillOpacity: "1",
};

const channelsOf = (hex: string): number[] => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));

const computed = (value: string): string => value.replaceAll(/#[0-9a-f]{6}/gu, (hex) => `rgb(${channelsOf(hex).join(", ")})`);

/** What an attribute of a drawing says of its look, such as `fill`. */
const drawnAs = (element: Element, name: string): string | null => (element instanceof SVGElement ? element.getAttribute(name.replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`)) : null);

/** A browser names the colour of a shadow first. */
const colourFirst = (value: string): string => value.replace(/^(.*px) (rgba?\(.*\))$/u, "$2 $1");

const real = globalThis.getComputedStyle;

const styleOf = (element: Element): CSSStyleDeclaration =>
  new Proxy(real(element), {
    get: (style, name) => {
      const value: unknown = Reflect.get(style, name, style);
      return colourFirst(computed(drawnAs(element, String(name)) ?? (typeof value === "string" && value !== "" ? value : UNSET[String(name)] ?? "")));
    },
  });

const pxOf = (length: string): number => Number(length.replace("px", ""));

const sizeOf = (element: Element): number => pxOf(styleOf(element).fontSize);

/** A letter is half as wide as it is high, and a line a fifth higher than its letters. */
const linesOf = (words: Node): DOMRect[] => {
  const holder = words.parentElement?.closest("[data-element]");
  if (words.parentElement === null || holder === null || holder === undefined) return [];
  const [{ left, top, width }, scale] = [holder.getBoundingClientRect(), scaleOf(holder)];
  const [size, inset] = [sizeOf(words.parentElement) * scale, pxOf(styleOf(holder).paddingLeft) * scale];
  const perLine = Math.max(1, Math.floor(width / (size / 2)));
  const text = words.textContent ?? "";
  const isOnItsSide = styleOf(holder).transform.includes("90deg");
  return Array.from({ length: Math.ceil(text.length / perLine) }, (_, line) =>
    new DOMRect(left + inset, top + line * size * 1.2, (Math.min(text.length - line * perLine, perLine) * size) / 2, size * 1.2))
    .map((line) => (isOnItsSide ? new DOMRect(line.x, line.y, line.height, line.width) : line));
};

const scaleOf = (element: Element): number => {
  const root = element.getRootNode();
  return root instanceof ShadowRoot && root.host instanceof HTMLElement ? Number(root.host.style.getPropertyValue("--scale")) : 1;
};

/** What is in a line of words is painted where the words are, and what is in a drawing where the drawing is. */
const boxOf = (element: Element): DOMRect => ((element.matches("span, sup, svg *") ? element.closest("[data-element]") : null) ?? element).getBoundingClientRect();

/** The parts that a drawing only keeps for another use are not painted. */
const isShown = (element: Element): boolean => !element.matches("defs, defs *");

const isAt = (element: Element, [x, y]: [number, number]): boolean => {
  const { left, top, right, bottom } = boxOf(element);
  return x >= left && x < right && y >= top && y < bottom;
};

function paintedAt(this: ShadowRoot, ...spot: [number, number]): Element[] {
  const onSlide = [...this.querySelectorAll("section")].some((section) => isAt(section, spot));
  const around = [this.host, document.body];
  return onSlide ? [...[...this.querySelectorAll("*")].filter((element) => isShown(element) && isAt(element, spot)).toReversed(), ...around] : around;
}

/** How much larger a drawing is shown than it says: as wide as its box is, beside its `viewBox`. */
function zoomed(this: SVGElement): Pick<DOMMatrix, "a" | "b"> {
  const drawn = this.closest("svg[data-element]");
  const [, , width = 1] = String(drawn?.getAttribute("viewBox")).split(" ").map(Number);
  return { a: boxOf(this).width / width, b: 0 };
}

/** Gives jsdom, which paints nothing, what a browser says of what it painted: each thing over those before it, and words as wide as they are long. */
export const paint = (): void => {
  showPictures();
  vi.stubGlobal("getComputedStyle", styleOf);
  const ranges = vi.spyOn(document, "createRange").mockImplementation(() => {
    const range = new Range();
    range.getClientRects = () => Object.assign(linesOf(range.startContainer), { item: () => null });
    return range;
  });
  ShadowRoot.prototype.elementsFromPoint = paintedAt;
  vi.stubGlobal("SVGGraphicsElement", SVGElement);
  Object.assign(SVGElement.prototype, { getScreenCTM: zoomed });
  onTestFinished(() => { ranges.mockRestore(); });
};
