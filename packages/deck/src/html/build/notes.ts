import type { SlideWords } from "../content.js";
import { type HtmlBox, type HtmlInside, isBlank, isBox, isDrawn, isWords } from "./boxes.js";
import { linesOf } from "./line.js";
import { refuse } from "./making.js";
import { WordReader } from "./word-reader.js";

/** Notes are in an `<aside>` right in the slide that says nothing of its look. Any other is on the slide. */
export const isNotes = (inside: HtmlInside): inside is HtmlBox => isBox(inside) && inside.node.tag === "aside" && inside.node.attributes.size === 0;

/** Reads what the speaker says. */
export class Notes extends WordReader {
  /** The paragraphs of some notes. */
  in({ children, look }: HtmlBox): SlideWords[][] {
    return linesOf(children)
      .map((line) => line.flatMap((inside) => (isWords(inside) ? [inside] : this.#paragraph(inside))))
      .filter((one) => !one.every(isBlank))
      .map((one) => this.wording.of(one, { around: look.environment }));
  }

  #paragraph(box: HtmlBox): HtmlInside[] {
    if (!isDrawn(box) && box.children.every(isWords)) return box.children;
    refuse(this.making, { node: box.node, code: "words_box", reason: "Notes are paragraphs of words: write <p> in the <aside>. For a box on the slide, use a <div>" });
    return [];
  }
}
