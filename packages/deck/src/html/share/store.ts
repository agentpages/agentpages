import { ID_PATTERN } from "@agentpages/protocol";
import type { Slide, SlideElement } from "../../elements/elements.js";
import type { ElementDraft, DraftCell, DraftContent, Dressed, DraftSlide } from "../build/draft.js";
import { type Making, refuse } from "../build/making.js";
import type { ElementContent, TableCell, SlideWords } from "../content.js";
import { cut } from "../faults/faults.js";
import { attributeOf, type TagNode } from "../source/nodes.js";
import type { Shared } from "./share.js";

/** A slide that was read, with the id it was given and what the speaker says. */
export interface HtmlSlide {
  /** Absent when the HTML gives none. */
  id?: string;
  slide: Slide;
  /** The paragraphs of the notes. */
  notes: SlideWords[][];
}

/** All in a slide that has a look. */
export const dressedIn = (slides: readonly DraftSlide[]): Dressed[] => slides.flatMap((slide) => [slide, ...slide.children.flatMap(within)]);

const cellsOf = (content: DraftContent | undefined): DraftCell[] => (content !== undefined && "rows" in content ? content.rows.flat() : []);

const within = (draft: ElementDraft): Dressed[] => [draft, ...cellsOf(draft.content), ...draft.children.flatMap(within)];

interface Storing {
  making: Making;
  shared: Shared;
  /** The ids that the deck has. */
  taken: ReadonlySet<string>;
  newId: () => string;
}

/** Gives every element its id, its styles and what it keeps itself. */
export class Stored {
  readonly contents: Map<string, ElementContent> = new Map();
  readonly #storing: Storing;
  readonly #ids = new Set<string>();
  /** Those of them that the HTML gives. */
  readonly #written = new Set<string>();

  constructor(storing: Storing) {
    this.#storing = storing;
  }

  slides(drafts: readonly DraftSlide[]): HtmlSlide[] {
    const slides = drafts.map((draft) => this.#slide(draft));
    this.#checkEnds();
    return slides;
  }

  #slide(draft: DraftSlide): HtmlSlide {
    const id = draft.node?.attributes.get("id")?.value;
    const slide = { ...this.#look(draft), attributes: draft.attributes, elements: draft.children.map((child) => this.#element(child)) };
    return { ...(id !== undefined && { id }), slide, notes: draft.notes };
  }

  #look(dressed: Dressed): { classes: string[]; style: Slide["style"] } {
    const { shared } = this.#storing;
    return { classes: shared.classesOf(dressed), style: shared.styleOf(dressed) };
  }

  #element(draft: ElementDraft): SlideElement {
    const id = this.#idOf(draft);
    if (draft.content !== undefined) this.contents.set(id, this.#content(draft.content));
    return { id, kind: draft.kind, ...this.#look(draft), attributes: draft.attributes, children: draft.children.map((child) => this.#element(child)) };
  }

  #content(content: DraftContent): ElementContent {
    return "rows" in content ? { rows: content.rows.map((row) => row.map((cell) => this.#cell(cell))) } : content;
  }

  #cell(cell: DraftCell): TableCell {
    const { header, colspan, rowspan, words } = cell;
    return { header, ...(colspan !== undefined && { colspan }), ...(rowspan !== undefined && { rowspan }), ...this.#look(cell), words };
  }

  /** The id that the HTML gives an element, or a new one. */
  #idOf(draft: ElementDraft): string {
    const id = (draft.node && this.#writtenId(draft.node)) ?? this.#freshId();
    this.#ids.add(id);
    return id;
  }

  #writtenId(node: TagNode): string | undefined {
    const id = attributeOf(node, "id");
    if (id === undefined) return undefined;
    const { making, taken } = this.#storing;
    if (!ID_PATTERN.test(id)) refuse(making, { node, code: "attribute_value", property: "id", reason: `id is "${cut(id)}", and takes 1 to 128 letters, digits, _ and -` });
    if (taken.has(id) || this.#ids.has(id)) refuse(making, { node, code: "id_taken", property: "id", reason: `Another element has the id "${cut(id)}". Give this one another, or none` });
    this.#written.add(id);
    return id;
  }

  #freshId(): string {
    const id = this.#storing.newId();
    return this.#ids.has(id) ? this.#freshId() : id;
  }

  /** A line ends at elements that are there. */
  #checkEnds(): void {
    const { making, taken } = this.#storing;
    const ids = [...this.#written].slice(0, 30).join(", ");
    for (const { node, name, id } of making.ends) {
      if (this.#ids.has(id) || taken.has(id)) continue;
      const known = ids === "" ? "None of this HTML has an id: give one to what the line leads to" : `There are: ${ids}`;
      refuse(making, { node, code: "target_none", property: name, reason: `No element has the id "${cut(id)}". ${known}` });
    }
  }
}
