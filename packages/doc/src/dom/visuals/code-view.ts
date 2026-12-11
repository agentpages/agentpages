import { escaped, isVisual, type Label } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import type { EditorView, NodeView, ViewMutationRecord } from "prosemirror-view";
import { type Around, drawnOf } from "./drawn.js";
import { LANGUAGES } from "./languages.js";

/** Where a block is, while it is in the document. */
export type Place = () => number | undefined;

const optionOf = ([value, name]: [string, string]): HTMLOptionElement => {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = name;
  return option;
};

const languagesFor = (language: string): [string, string][] => (LANGUAGES.some(([value]) => value === language) ? [...LANGUAGES] : [...LANGUAGES, [language, language]]);

/**
 * A block of code: its language to pick, and its source. The source of a visual is drawn above it and shown only while
 * the caret is in it. While the source cannot be drawn, the last drawing that could stays, with what is wrong.
 */
export class CodeView implements NodeView {
  readonly dom: HTMLElement = document.createElement("pre");
  readonly contentDOM: HTMLElement = document.createElement("code");
  readonly #bar = document.createElement("div");
  readonly #picker = document.createElement("select");
  readonly #drawn = document.createElement("div");
  readonly #problem = document.createElement("p");
  readonly #view: EditorView;
  readonly #place: Place;
  readonly #around: Omit<Around, "within" | "relabel">;
  #node: Node;
  #drawing = 0;

  constructor(node: Node, { view, place, around }: { view: EditorView; place: Place; around: Omit<Around, "within" | "relabel"> }) {
    [this.#node, this.#view, this.#place, this.#around] = [node, view, place, around];
    this.#bar.className = "code-bar";
    this.#drawn.className = "drawn";
    this.#problem.className = "problem";
    this.#problem.setAttribute("role", "status");
    for (const part of [this.#bar, this.#drawn]) part.contentEditable = "false";
    this.#picker.setAttribute("aria-label", "Language");
    this.#picker.addEventListener("change", () => {
      this.#setLanguage(this.#picker.value);
    });
    this.#drawn.addEventListener("click", (event) => {
      if (!(event.target instanceof Element && event.target.closest(".label, .label-editor, details, a") !== null)) this.#editSource();
    });
    this.#bar.append(this.#picker);
    this.dom.append(this.#bar, this.#drawn, this.contentDOM);
    this.#show();
  }

  update(node: Node): boolean {
    if (node.type !== this.#node.type || node.attrs.kind !== "code") return false;
    const before = this.#node;
    this.#node = node;
    this.#show(before);
    return true;
  }

  stopEvent(event: Event): boolean {
    return event.target instanceof globalThis.Node && (this.#bar.contains(event.target) || this.#drawn.contains(event.target));
  }

  ignoreMutation(mutation: ViewMutationRecord): boolean {
    return mutation.type !== "selection" && (this.#bar.contains(mutation.target) || this.#drawn.contains(mutation.target) || mutation.target === this.dom);
  }

  destroy(): void {
    this.#drawing += 1;
  }

  #show(before?: Node): void {
    const { id, depth, language, align } = this.#node.attrs;
    Object.assign(this.dom.dataset, { block: String(id), depth: String(depth), kind: "code", language: String(language) });
    this.dom.toggleAttribute("data-align", align !== null);
    if (align !== null) this.dom.dataset.align = String(align);
    if (before?.attrs.language !== language) this.#picker.replaceChildren(...languagesFor(String(language)).map(optionOf));
    this.#picker.value = String(language);
    this.dom.toggleAttribute("data-drawn", isVisual(language));
    if (before === undefined || before.attrs.language !== language || before.textContent !== this.#node.textContent) void this.#draw();
  }

  async #draw(): Promise<void> {
    this.#drawing += 1;
    const [drawing, language, source] = [this.#drawing, String(this.#node.attrs.language), this.#node.textContent];
    if (!isVisual(language)) {
      this.#drawn.replaceChildren();
      return;
    }
    const around = { ...this.#around, within: this.#drawn, relabel: (label: Label, words: string) => { this.#relabel(label, words); } };
    try {
      const drawn = await drawnOf(language, { source, around });
      if (drawing === this.#drawing) this.#drawn.replaceChildren(drawn);
    } catch (error) {
      if (drawing !== this.#drawing) return;
      this.#problem.textContent = error instanceof Error ? error.message : String(error);
      this.#drawn.querySelector(".problem")?.remove();
      this.#drawn.append(this.#problem);
    }
  }

  #setLanguage(language: string): void {
    const pos = this.#place();
    if (pos !== undefined) this.#view.dispatch(this.#view.state.tr.setNodeAttribute(pos, "language", language));
  }

  #editSource(): void {
    const pos = this.#place();
    if (pos === undefined) return;
    const { state } = this.#view;
    this.#view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, pos + this.#node.nodeSize - 1)));
    this.#view.focus();
  }

  #relabel({ from, to }: Label, words: string): void {
    const pos = this.#place();
    if (pos !== undefined) this.#view.dispatch(this.#view.state.tr.insertText(escaped(words), pos + 1 + from, pos + 1 + to));
  }
}
