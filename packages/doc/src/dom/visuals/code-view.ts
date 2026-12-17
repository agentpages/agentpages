import { escaped, isVisual, type Label, wordsWithout } from "@agentpages/prose";
import { Fragment, type Node } from "prosemirror-model";
import { NodeSelection, TextSelection } from "prosemirror-state";
import type { EditorView, ViewMutationRecord } from "prosemirror-view";
import { hasThread } from "../review/threads.js";
import { type DrawPorts, drawnOf } from "./drawn.js";
import { LANGUAGES } from "./languages.js";
import { type PositionOf, ShownBlock } from "./shown.js";

const optionOf = ([value, name]: [string, string]): HTMLOptionElement => {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = name;
  return option;
};

const languagesFor = (language: string): [string, string][] => (LANGUAGES.some(([value]) => value === language) ? [...LANGUAGES] : [...LANGUAGES, [language, language]]);

/** Whether an event is on a part of a drawing that does something of its own. */
const isOwn = ({ target }: Event): boolean => target instanceof Element && target.closest(".label, .label-editor, details, a") !== null;

/** The source as it stands, without what someone suggests to write in it. */
const sourceOf = (node: Node): string => wordsWithout(node, "ins");

/** Where a letter of the source as it stands is among all letters. */
const placeIn = (node: Node, at: number): number => {
  let [left, place] = [at, 0];
  for (const letters of node.children) {
    const standing = sourceOf(node.copy(Fragment.from(letters))).length;
    if (standing > 0 && left <= standing) return place + left;
    left -= standing;
    place += letters.nodeSize;
  }
  return place;
};

/**
 * A block of code: its language to pick, and its source. The source of a visual is drawn above it and shown only while
 * the caret is in it. While the source cannot be drawn, the last drawing that could stays, with what is wrong.
 */
export class CodeView extends ShownBlock {
  readonly dom: HTMLElement = document.createElement("pre");
  readonly contentDOM: HTMLElement = document.createElement("code");
  readonly #bar = document.createElement("div");
  readonly #picker = document.createElement("select");
  readonly #drawn = document.createElement("div");
  readonly #problem = document.createElement("p");
  readonly #view: EditorView;
  readonly #place: PositionOf;
  readonly #around: Omit<DrawPorts, "within" | "canRelabel" | "relabel" | "scope">;
  #drawing = 0;

  constructor(node: Node, { view, place, around }: { view: EditorView; place: PositionOf; around: Omit<DrawPorts, "within" | "canRelabel" | "relabel" | "scope"> }) {
    super(node);
    [this.#view, this.#place, this.#around] = [view, place, around];
    this.#bar.className = "code-bar";
    this.#drawn.className = "drawn";
    this.#problem.className = "problem";
    this.#problem.setAttribute("role", "status");
    for (const part of [this.#bar, this.#drawn]) part.contentEditable = "false";
    this.#picker.setAttribute("aria-label", "Language");
    this.#picker.addEventListener("change", () => {
      this.#setLanguage(this.#picker.value);
    });
    this.#drawn.addEventListener("click", (event) => { if (!isOwn(event)) this.#choose(event); });
    this.#drawn.addEventListener("dblclick", (event) => { if (!isOwn(event)) this.#editSource(); });
    this.#bar.append(this.#picker);
    this.dom.append(this.#bar, this.#drawn, this.contentDOM);
    this.show();
  }

  ignoreMutation(mutation: ViewMutationRecord): boolean {
    return mutation.type !== "selection" && (this.#bar.contains(mutation.target) || this.#drawn.contains(mutation.target) || mutation.target === this.dom);
  }

  destroy(): void {
    this.#drawing += 1;
  }

  protected isShown(node: Node): boolean {
    return node.attrs.kind === "code";
  }

  protected ownParts(): Element[] {
    return [this.#bar, this.#drawn];
  }

  protected show(before?: Node): void {
    const { language } = this.node.attrs;
    this.placed({ kind: "code", language: String(language) });
    if (before?.attrs.language !== language) this.#picker.replaceChildren(...languagesFor(String(language)).map(optionOf));
    this.#picker.value = String(language);
    this.dom.toggleAttribute("data-drawn", isVisual(language));
    if (before === undefined || before.attrs.language !== language || sourceOf(before) !== sourceOf(this.node)) void this.#draw();
  }

  async #draw(): Promise<void> {
    this.#drawing += 1;
    const [drawing, language, source] = [this.#drawing, String(this.node.attrs.language), sourceOf(this.node)];
    if (!isVisual(language)) {
      this.#drawn.replaceChildren();
      return;
    }
    const around = { ...this.#around, scope: `drawing-${String(this.node.attrs.id)}-`, within: this.#drawn, canRelabel: () => this.#view.editable, relabel: (label: Label, words: string) => { this.#relabel(label, words); } };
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

  /** Chooses the thread on the visual as a click on a picture does, or else opens its source. */
  #choose(event: MouseEvent): void {
    const pos = this.#place();
    if (pos === undefined) return;
    if (!hasThread(this.#view.state, this.node)) {
      this.#editSource();
      return;
    }
    this.#view.dispatch(this.#view.state.tr.setSelection(NodeSelection.create(this.#view.state.doc, pos)));
    this.#view.someProp("handleClick", (handle) => handle(this.#view, pos, event));
  }

  #editSource(): void {
    const pos = this.#place();
    if (pos === undefined) return;
    const { state } = this.#view;
    this.#view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, pos + this.node.nodeSize - 1)));
    this.#view.focus();
  }

  #relabel({ from, to }: Label, words: string): void {
    const pos = this.#place();
    if (pos !== undefined) this.#view.dispatch(this.#view.state.tr.insertText(escaped(words), pos + 1 + placeIn(this.node, from), pos + 1 + placeIn(this.node, to)));
  }
}
