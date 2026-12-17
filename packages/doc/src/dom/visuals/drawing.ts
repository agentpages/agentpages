import { type Label, labelsOf, type XmlElement } from "@agentpages/prose";
import { svgElement } from "./svg.js";

/** Gives labels other words, where the person can write. */
export interface Labelling {
  canRelabel: () => boolean;
  relabel: (label: Label, words: string) => void;
}

/** An attribute with its ids, and the references to them, made those of one drawing alone: `prose` lets them lead nowhere else. */
const scopedAttr = ([name, value]: [string, string], scope: string): [string, string] => {
  if (name === "id") return [name, scope + value];
  if (name === "href" || name === "xlink:href") return [name, value.replace("#", `#${scope}`)];
  return [name, value.replaceAll(/url\(#/giu, `url(#${scope}`)];
};

const elementOf = ({ name, attrs, children }: XmlElement, scope: string): SVGElement => {
  const element = svgElement(name, Object.fromEntries(attrs.map((attr) => scopedAttr(attr, scope))));
  const label = attrs.find(([key]) => key === "id")?.[1];
  if (name === "text" && label !== undefined) element.dataset.label = label;
  element.append(...children.map((child) => ("name" in child ? elementOf(child, scope) : document.createTextNode(child.text))));
  return element;
};

const editorOf = (label: Label, { within, relabel }: { within: HTMLElement } & Pick<Labelling, "relabel">): HTMLInputElement => {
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
const editLabel = (target: Element, { label, within, relabel }: { label: Label; within: HTMLElement } & Pick<Labelling, "relabel">): void => {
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
 * words of a label to type others. Its ids begin with `scope`, so that they are those of no other drawing and nothing else on the page.
 */
export const drawingFrom = (root: XmlElement, { within, canRelabel, relabel, scope }: Labelling & { within: HTMLElement; scope: string }): SVGElement => {
  const svg = elementOf(root, scope);
  const labels = new Map(labelsOf(root).map((label) => [label.id, label]));
  svg.addEventListener("click", (event) => {
    const target = event.target instanceof SVGElement ? event.target.closest<SVGElement>("text[data-label]") : null;
    if (target === null || !canRelabel()) return;
    const label = labels.get(String(target.dataset.label));
    if (label === undefined) return;
    event.preventDefault();
    editLabel(target, { label, within, relabel });
  });
  for (const text of svg.querySelectorAll<SVGElement>("text[data-label]")) text.classList.toggle("label", labels.has(String(text.dataset.label)));
  return svg;
};
