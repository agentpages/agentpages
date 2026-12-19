import type { SlideElement } from "../../elements/elements.js";
import type { ElementContent, TableCell } from "../../html/content.js";
import { faultIn, putAt } from "../../html/fill.js";
import { writeSlide } from "../../html/write/write.js";
import type { Draft } from "../draft.js";
import { readInto } from "../html.js";
import { refusedFor } from "../refused.js";
import { within } from "../snapshot.js";
import { type NewSlide, newSlides } from "../slides.js";
import type { Holder } from "./parts.js";

/** What stands in words where the HTML that was sent goes. */
export const MARK = "";

type SentKind = "items" | "rows";

const MARKED: Readonly<Record<SentKind, string>> = { items: `<li>${MARK}</li>`, rows: `<tr><td>${MARK}</td></tr>` };

const STRUCTURAL = /<(?:li|tr|td|th|thead|tbody|tfoot)[\s>]/iu;

/** Whether some HTML is items of a list. */
export const areItems = (html: string): boolean => /^\s*<li[\s>]/iu.test(html);

/** Whether some HTML is rows of a table. */
export const areRows = (html: string): boolean => /^\s*<tr[\s>]/iu.test(html);

const notInline = (sent: string): Error =>
  refusedFor("not_inline", `content.html: ${JSON.stringify(sent.slice(0, 60))} is more than words in a line. Beside a quoted item, <li> adds items. Elements go beside an element or take its place: send { element } in place of the words.`);

export interface SentWords extends Holder {
  /** What the slide holds now, with a mark where `sent` goes. */
  held: NewSlide["words"];
  /** HTML, as it was sent. */
  sent?: string;
  /** Whether `sent` is items or rows rather than words in a line. */
  as?: SentKind;
}

/** Only one element, with those that it is in. */
const only = (elements: readonly SlideElement[], id: string | undefined): SlideElement[] =>
  elements.filter((one) => within([one]).some((inner) => inner.id === id)).map((one) => Object.assign({}, one, { children: only(one.children, id) }));

/** Reads a slide that has only one element, or only its notes, with the HTML that was sent in its place. */
const readBack = (draft: Draft, { id, elements, held, sent, as }: { id: string; elements: SlideElement[]; held: NewSlide["words"]; sent: string; as: SentKind | undefined }): NewSlide[] => {
  if (as === undefined && STRUCTURAL.test(sent)) throw notInline(sent);
  const html = writeSlide({ slide: { ...draft.slide(id).slide, elements }, notes: held.notes }, { theme: draft.now.deck.theme, contents: held.contents });
  const filled = putAt(html, { mark: as === undefined ? MARK : MARKED[as], field: "content.html", sent });
  return newSlides(readInto(draft, { html: filled.html, as: "slides", kept: id, replaced: new Set(within(elements).map((one) => one.id)), say: (fault) => faultIn(filled, fault) }));
};

const shapeOf = (held: NewSlide["words"], id: string): string => Object.keys(held.contents.get(id) ?? {}).join();

export interface ReadWords {
  was: SlideElement[];
  now: NewSlide;
}

/** Writes an element or some notes as HTML, and reads that. */
export const readWords = (draft: Draft, { slide: id, element, held, sent = "", as }: SentWords): ReadWords[] => {
  const elements = only(draft.slide(id).slide.elements, element);
  return readBack(draft, { id, elements, held: { ...held, notes: element === undefined ? held.notes : [] }, sent, as }).map((now) => {
    const [was, is] = [within(elements), within(now.slide.elements)];
    const isSame = was.length === is.length && was.every((one, at) => one.id === is[at]?.id && shapeOf(held, one.id) === shapeOf(now.words, one.id));
    if (!isSame) throw notInline(sent);
    return { was, now };
  });
};

const ONE_CELL: ElementContent = { rows: [[{ header: false, classes: [], style: {}, words: [{ text: MARK }] }]] };

/** Reads rows as those of a table are read. */
export const readRows = (draft: Draft, { slide, element, sent }: { slide: string; element: string; sent: string }): TableCell[][] => {
  const { words } = draft.slide(slide);
  return readWords(draft, { slide, element, sent, as: "rows", held: { ...words, contents: new Map([...words.contents, [element, ONE_CELL]]) } }).flatMap(({ now }) => {
    const content = now.words.contents.get(element);
    return content !== undefined && "rows" in content ? content.rows : [];
  });
};
