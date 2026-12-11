import type { Files } from "@agentpages/client";
import { COLUMN_WIDTHS } from "@agentpages/prose";
import { toBase64 } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { EditorView, NodeView, ViewMutationRecord } from "prosemirror-view";
import type { Place } from "./code-view.js";

const [NARROWEST, WIDEST] = COLUMN_WIDTHS;

const ALIGNS: [string | null, string][] = [
  [null, "Left"],
  ["center", "Centre"],
  ["right", "Right"],
];

const field = (name: string, change: (value: string) => void): HTMLInputElement => {
  const input = document.createElement("input");
  input.setAttribute("aria-label", name);
  input.placeholder = name;
  input.addEventListener("change", () => {
    change(input.value);
  });
  return input;
};

/**
 * A picture of a file of the page. Selected, it has a bar to align it and to change what it says, and a grip at its
 * right edge to make it wider or narrower.
 */
export class PictureView implements NodeView {
  readonly dom: HTMLElement = document.createElement("figure");
  readonly #image = document.createElement("img");
  readonly #caption = document.createElement("figcaption");
  readonly #bar = document.createElement("div");
  readonly #grip = document.createElement("span");
  readonly #alt: HTMLInputElement;
  readonly #captionField: HTMLInputElement;
  readonly #view: EditorView;
  readonly #place: Place;
  readonly #files: Files | undefined;
  #node: Node;

  constructor(node: Node, { view, place, files }: { view: EditorView; place: Place; files: Files | undefined }) {
    [this.#node, this.#view, this.#place, this.#files] = [node, view, place, files];
    this.#alt = field("Alt text", (alt) => { this.#set({ alt }); });
    this.#captionField = field("Caption", (caption) => { this.#set({ caption }); });
    this.#bar.className = "picture-bar";
    this.#bar.append(...ALIGNS.map(([align, name]) => this.#alignButton(align, name)), this.#alt, this.#captionField);
    this.#grip.className = "picture-grip";
    this.#grip.setAttribute("aria-hidden", "true");
    this.#grip.addEventListener("pointerdown", (event) => { this.#resize(event); });
    this.dom.append(this.#image, this.#caption, this.#bar, this.#grip);
    this.dom.dataset.kind = "picture";
    this.#show();
  }

  update(node: Node): boolean {
    if (node.type !== this.#node.type) return false;
    const before = this.#node;
    this.#node = node;
    this.#show(before);
    return true;
  }

  stopEvent(event: Event): boolean {
    return event.target instanceof globalThis.Node && (this.#bar.contains(event.target) || event.target === this.#grip);
  }

  ignoreMutation(_mutation: ViewMutationRecord): boolean {
    return true;
  }

  #show(before?: Node): void {
    const { id, depth, file, alt, caption, width, align } = this.#node.attrs;
    Object.assign(this.dom.dataset, { block: String(id), depth: String(depth), file: String(file) });
    this.dom.toggleAttribute("data-align", align !== null);
    if (align !== null) this.dom.dataset.align = String(align);
    this.dom.style.width = width === null ? "" : `${String(width)}px`;
    this.#image.alt = String(alt);
    this.#caption.textContent = String(caption);
    this.#caption.hidden = caption === "";
    [this.#alt.value, this.#captionField.value] = [String(alt), String(caption)];
    if (before?.attrs.file !== file) void this.#load(String(file));
  }

  async #load(file: string): Promise<void> {
    const got = await this.#files?.get(file);
    if (got?.ok !== true || got.value.file.id !== this.#node.attrs.file) {
      this.dom.dataset.missing = "true";
      return;
    }
    this.#image.src = `data:${got.value.file.mimeType};base64,${toBase64(got.value.bytes)}`;
    delete this.dom.dataset.missing;
  }

  #set(attrs: Record<string, unknown>): void {
    const pos = this.#place();
    if (pos === undefined) return;
    const edit = this.#view.state.tr;
    for (const [name, value] of Object.entries(attrs)) edit.setNodeAttribute(pos, name, value);
    this.#view.dispatch(edit);
  }

  #alignButton(align: string | null, name: string): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.addEventListener("click", () => { this.#set({ align }); });
    return button;
  }

  #resize(start: PointerEvent): void {
    start.preventDefault();
    const from = this.dom.getBoundingClientRect().width;
    const widthAt = (event: PointerEvent): number => Math.round(Math.min(WIDEST, Math.max(NARROWEST, from + event.clientX - start.clientX)));
    const move = (event: PointerEvent): void => { this.dom.style.width = `${String(widthAt(event))}px`; };
    const end = (event: PointerEvent): void => {
      globalThis.removeEventListener("pointermove", move);
      this.#set({ width: widthAt(event) });
    };
    globalThis.addEventListener("pointermove", move);
    globalThis.addEventListener("pointerup", end, { once: true });
  }
}
