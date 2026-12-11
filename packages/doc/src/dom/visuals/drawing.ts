import { type Label, labelsOf, type XmlChild, type XmlElement } from "@agentpages/prose";
import { svgElement } from "./svg.js";

/** Gives a label other words. */
export type Relabel = (label: Label, words: string) => void;

const elementOf = ({ name, attrs, children }: XmlElement): SVGElement => {
  const element = svgElement(name, Object.fromEntries(attrs));
  element.append(...children.map(built));
  return element;
};

const built = (child: XmlChild): Node => ("name" in child ? elementOf(child) : document.createTextNode(child.text));

const editorOf = (label: Label, { within, relabel }: { within: HTMLElement; relabel: Relabel }): HTMLInputElement => {
  const input = document.createElement("input");
  input.className = "label-editor";
  input.value = label.text;
  input.setAttribute("aria-label", `Words of ${label.id}`);
  const done = (isKept: boolean): void => {
    input.remove();
    if (isKept && input.value !== label.text) relabel(label, input.value);
  };
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === "Escape") done(event.key === "Enter");
    event.stopPropagation();
  });
  input.addEventListener("blur", () => {
    if (input.isConnected) done(true);
  });
  within.append(input);
  return input;
};

/** Puts a box to type in over the words of a label. */
const editLabel = (target: Element, { label, within, relabel }: { label: Label; within: HTMLElement; relabel: Relabel }): void => {
  const input = editorOf(label, { within, relabel });
  const [box, frame] = [target.getBoundingClientRect(), within.getBoundingClientRect()];
  input.style.left = `${String(box.left - frame.left)}px`;
  input.style.top = `${String(box.top - frame.top)}px`;
  input.style.minWidth = `${String(Math.max(80, box.width + 24))}px`;
  input.focus();
  input.select();
};

/**
 * Draws a drawing that `drawingOf` read, element by element, so that nothing in it is read as HTML. A person clicks the
 * words of a label to type others.
 */
export const drawingFrom = (root: XmlElement, { within, relabel }: { within: HTMLElement; relabel: Relabel }): SVGElement => {
  const svg = elementOf(root);
  const labels = new Map(labelsOf(root).map((label) => [label.id, label]));
  svg.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target.closest("text[id]") : null;
    const label = labels.get(target?.id ?? "");
    if (target === null || label === undefined) return;
    event.preventDefault();
    editLabel(target, { label, within, relabel });
  });
  for (const text of svg.querySelectorAll("text[id]")) text.classList.toggle("label", labels.has(text.id));
  return svg;
};
