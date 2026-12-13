import type { BoardElement, BoardPicture, BoardShape, ElementById } from "@agentpages/board";
import { make, makeSvg, type Pictures } from "@agentpages/parts";
import type { BoardBox } from "@agentpages/protocol";
import { drawing } from "./drawing.js";
import type { RoomyWords } from "./fit.js";
import { lineParts } from "./line.js";
import { penParts } from "./pen.js";
import { wordsOf } from "./words.js";

/** What an element is drawn from beside itself. */
export interface Source {
  elementOf: ElementById;
  pictures: Pictures;
}

interface Drawing extends Source {
  box: BoardBox;
  /** What the element is drawn in. */
  node: HTMLElement;
}

/** The look of an element by the names of its properties, which the style sheet goes by. */
const lookOf = (element: BoardElement): Record<string, string> => ({
  ...("fill" in element && { fill: element.fill }),
  ...("color" in element && { color: element.color }),
  ...("stroke-width" in element && { strokeWidth: element["stroke-width"] }),
  ...("stroke-style" in element && { strokeStyle: element["stroke-style"] }),
  ...("text-size" in element && { textSize: element["text-size"] }),
  ...("shape" in element && { shape: element.shape }),
});

const outlineOf = ({ shape, size: [w, h] }: BoardShape): Element[] =>
  shape === "diamond" ? [drawing([makeSvg("path", { attributes: { class: "stroke", d: `M${String(w / 2)} 0L${String(w)} ${String(h / 2)}L${String(w / 2)} ${String(h)}L0 ${String(h / 2)}Z` } })])] : [];

const show = async (image: HTMLImageElement, address: Promise<string | undefined>): Promise<void> => {
  const found = await address;
  if (found !== undefined && image.src !== found) image.src = found;
};

/** The picture that was shown already stays, so that it does not blink. */
const drawPicture = ({ file, alt }: BoardPicture, { node, pictures }: Drawing): void => {
  const image = node.querySelector("img") ?? make("img", { attributes: { draggable: "false" } });
  image.alt = alt;
  node.replaceChildren(image);
  void show(image, pictures.address(file));
};

const filledWith = (node: HTMLElement, { roomy, before = [] }: { roomy: RoomyWords; before?: Element[] }): RoomyWords => {
  node.replaceChildren(...before, roomy.words);
  return roomy;
};

/** Draws an element into its node. Gives its words, if they are to fit it. */
export const draw = (element: BoardElement, drawn: Drawing): RoomyWords | undefined => {
  const { node, box, elementOf } = drawn;
  node.className = element.kind;
  Object.assign(node.dataset, lookOf(element));
  if (element.kind === "sticky") return filledWith(node, { roomy: wordsOf(element) });
  if (element.kind === "shape") return filledWith(node, { roomy: wordsOf(element), before: outlineOf(element) });
  if (element.kind === "text") node.replaceChildren(wordsOf(element).words);
  if (element.kind === "line") node.replaceChildren(...lineParts(element, { corner: box, elementOf }));
  if (element.kind === "pen") node.replaceChildren(...penParts(element, box));
  if (element.kind === "picture") drawPicture(element, drawn);
  return undefined;
};
