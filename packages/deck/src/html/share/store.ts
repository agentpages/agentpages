import { ID_PATTERN } from "@agentpages/protocol";
import type { Slide, SlideElement } from "../../elements/elements.js";
import type { LineEnd } from "../../properties/attributes.js";
import type { ElementDraft, DraftCell, DraftContent, Dressed, DraftSlide } from "../build/draft.js";
import { type HtmlMaking, refuse } from "../build/making.js";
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
  making: HtmlMaking;
  shared: Shared;
  /** The ids that the deck has. */
  taken: ReadonlySet<string>;
  newId: () => string;
}

/** Gives every element its id, its styles and what it keeps itself. */
export class Stored {
  readonly contents: Map<string, ElementContent> = new Map();
  readonly #storing: Storing;
  readonly #ids = new Map<string, ElementDraft>();

  constructor(storing: Storing) {
    this.#storing = storing;
  }

  slides(drafts: readonly DraftSlide[]): HtmlSlide[] {
    const slides = drafts.map((draft) => this.#slide(draft));
    for (const { children } of drafts) for (const child of children) this.#checkEnds(child);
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
    const written = draft.node && attributeOf(draft.node, "id");
    if (draft.node !== undefined && written !== undefined) this.#checkId(draft.node, written);
    const id = written ?? this.#freshId();
    this.#ids.set(id, draft);
    return id;
  }

  #checkId(node: TagNode, id: string): void {
    const { making, taken } = this.#storing;
    if (!ID_PATTERN.test(id)) refuse(making, { node, code: "attribute_value", property: "id", reason: `id is "${cut(id)}", and takes 1 to 128 letters, digits, _ and -` });
    if (taken.has(id) || this.#ids.has(id)) refuse(making, { node, code: "id_taken", property: "id", reason: `Another element has the id "${cut(id)}". Give this one another, or none` });
  }

  #freshId(): string {
    const id = this.#storing.newId();
    return this.#ids.has(id) ? this.#freshId() : id;
  }

  /** A line ends at elements that are there. */
  #checkEnds(draft: ElementDraft): void {
    for (const name of ["from", "to"] as const) this.#checkEnd(draft, { name, end: draft.attributes[name] });
    for (const child of draft.children) this.#checkEnds(child);
  }

  #checkEnd({ node }: ElementDraft, { name, end }: { name: "from" | "to"; end: LineEnd | undefined }): void {
    const { making, taken } = this.#storing;
    if (node === undefined || end === undefined || "x" in end || this.#ids.has(end.element) || taken.has(end.element)) return;
    const known = [...this.#ids].filter(([, { node: one }]) => one?.attributes.has("id") === true).map(([id]) => id);
    const reason = `No element has the id "${cut(end.element)}". ${known.length === 0 ? "None of this HTML has an id: give one to what the line leads to" : `There are: ${known.slice(0, 30).join(", ")}`}`;
    refuse(making, { node, code: "target_none", property: name, reason });
  }
}
