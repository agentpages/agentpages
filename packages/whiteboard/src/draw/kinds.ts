import type { BoardElement, BoardLine, BoardPicture, BoardShape } from "@agentpages/board";
import { make, makeSvg, type Pictures } from "@agentpages/parts";
import type { BoardBox, BoardPoint } from "@agentpages/protocol";
import { drawing } from "./drawing.js";
import type { RoomyWords } from "./fit.js";
import { lineParts } from "./line.js";
import { penParts } from "./pen.js";
import { wordsOf } from "./words.js";

/** An element together with its box, and its ends when it is a line. */
export type DrawnElement =
  | { element: Exclude<BoardElement, BoardLine>; box: BoardBox }
  | { element: BoardLine; box: BoardBox; ends: readonly [BoardPoint, BoardPoint] };

interface Drawing {
  pictures: Pictures;
  /** What the element is drawn in. */
  node: HTMLElement;
}

/** The look of an element by the names of its properties, which the style sheet goes by. */
export const lookOf = (element: BoardElement): Record<string, string> => ({
  ...("fill" in element && { fill: element.fill }),
  ...("color" in element && { color: element.color }),
  ...("stroke-width" in element && { strokeWidth: element["stroke-width"] }),
  ...("stroke-style" in element && { strokeStyle: element["stroke-style"] }),
  ...("text-size" in element && { textSize: element["text-size"] }),
  ...("shape" in element && { shape: element.shape }),
});

const outlineOf = ({ shape, size: [w, h] }: BoardShape): Element[] =>
  shape === "diamond" ? [drawing([makeSvg("path", { attributes: { class: "stroke", d: `M${String(w / 2)} 0L${String(w)} ${String(h / 2)}L${String(w / 2)} ${String(h)}L0 ${String(h / 2)}Z` } })])] : [];

/** Says of a picture how it is: `late` until it is there, then `shown`, or `lost` when it cannot be. Its words are seen only then. */
const pictureIn = (node: HTMLElement): HTMLImageElement => {
  const image = make("img", { attributes: { draggable: "false" } });
  node.dataset.picture = "late";
  image.addEventListener("load", () => {
    node.dataset.picture = "shown";
  });
  image.addEventListener("error", () => {
    node.dataset.picture = "lost";
  });
  return image;
};

const show = async ({ node, image }: { node: HTMLElement; image: HTMLImageElement }, address: Promise<string | undefined>): Promise<void> => {
  const found = await address;
  if (found === undefined) node.dataset.picture = "lost";
  else if (image.src !== found) image.src = found;
};

/** The picture that was shown already stays, so that it does not blink. */
const drawPicture = ({ file, alt }: BoardPicture, { node, pictures }: Drawing): void => {
  const image = node.querySelector("img") ?? pictureIn(node);
  image.alt = alt;
  node.replaceChildren(image);
  void show({ node, image }, pictures.address(file));
};

const filledWith = (node: HTMLElement, { roomy, before = [] }: { roomy: RoomyWords; before?: Element[] }): RoomyWords => {
  node.replaceChildren(...before, roomy.words);
  return roomy;
};

/** Draws an element into its node. Gives its words, if they are to fit it. */
export const draw = (drawn: DrawnElement, target: Drawing): RoomyWords | undefined => {
  const { element, box } = drawn;
  const { node } = target;
  node.className = element.kind;
  Object.assign(node.dataset, lookOf(element));
  if (element.kind === "sticky") return filledWith(node, { roomy: wordsOf(element) });
  if (element.kind === "shape") return filledWith(node, { roomy: wordsOf(element), before: outlineOf(element) });
  if (element.kind === "text") node.replaceChildren(wordsOf(element).words);
  if ("ends" in drawn) node.replaceChildren(...lineParts(drawn.element, { corner: box, ends: drawn.ends }));
  if (element.kind === "pen") node.replaceChildren(...penParts(element, box));
  if (element.kind === "picture") drawPicture(element, target);
  return undefined;
};
