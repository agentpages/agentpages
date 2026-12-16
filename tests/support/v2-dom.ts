import { TextSelection } from "prosemirror-state";
import { onTestFinished } from "vitest";
import { box, type Editor } from "./doc-editor.ts";

export const tick = async (): Promise<void> => {
  await Promise.resolve();
  await new Promise((done) => {
    setTimeout(done, 0);
  });
};

export const findEl = <T extends Element>(root: ParentNode, [selector, kind]: [string, abstract new () => T]): T => {
  const match = root.querySelector(selector);
  if (match instanceof kind) return match;
  throw new TypeError(`Expected ${selector}`);
};

export const htmlIn = (root: ParentNode, selector: string): HTMLElement => findEl(root, [selector, HTMLElement]);
export const inputIn = (root: ParentNode, selector: string): HTMLInputElement => findEl(root, [selector, HTMLInputElement]);
export const buttonIn = (root: ParentNode, selector: string): HTMLButtonElement => findEl(root, [selector, HTMLButtonElement]);
export const formIn = (root: ParentNode, selector: string): HTMLFormElement => findEl(root, [selector, HTMLFormElement]);
export const imageIn = (root: ParentNode, selector: string): HTMLImageElement => findEl(root, [selector, HTMLImageElement]);
export const selectIn = (root: ParentNode, selector: string): HTMLSelectElement => findEl(root, [selector, HTMLSelectElement]);
export const svgIn = (root: ParentNode, selector: string): SVGElement => findEl(root, [selector, SVGElement]);
export const frameIn = (root: ParentNode): HTMLIFrameElement => findEl(root, ["iframe", HTMLIFrameElement]);

export const setTwoParagraphs = (view: Editor["view"]): void => {
  const { state } = view;
  const two = [
    state.schema.node("textblock", { id: "a1", kind: "paragraph" }, state.schema.text("first")),
    state.schema.node("textblock", { id: "a2", kind: "paragraph" }),
  ];
  view.dispatch(state.tr.replaceWith(0, state.doc.content.size, two));
};

export const pressKey = (target: EventTarget, key: string): KeyboardEvent => {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
};

export const collapseSelectionTo = async (target: Pick<Editor, "element" | "view">, node: Node): Promise<void> => {
  target.view.dispatch(target.view.state.tr.setSelection(TextSelection.create(target.view.state.doc, 1)));
  box(target).focus();
  getSelection()?.collapse(node, 0);
  document.dispatchEvent(new Event("selectionchange"));
  await tick();
};

export const scriptFor = (origin: string): HTMLScriptElement => {
  const found = [...document.head.querySelectorAll("script")].find((tag) => tag.src.startsWith(origin));
  if (found === undefined) throw new Error(`Missing script for ${origin}`);
  onTestFinished(() => {
    found.remove();
  });
  return found;
};

export const setGlobal = (name: string, value: unknown): void => {
  const had = Object.hasOwn(globalThis, name);
  const prev: unknown = Reflect.get(globalThis, name);
  Reflect.set(globalThis, name, value);
  onTestFinished(() => {
    if (had) Reflect.set(globalThis, name, prev);
    else Reflect.deleteProperty(globalThis, name);
  });
};
