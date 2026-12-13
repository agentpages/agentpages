import type { SlideElement } from "../../elements/elements.js";
import { faultIn, putAt } from "../../html/fill.js";
import { writeSlide } from "../../html/write/write.js";
import type { Draft } from "../draft.js";
import { readInto } from "../html.js";
import { differenceIn } from "../making.js";
import { refusedFor } from "../refused.js";
import { within } from "../snapshot.js";
import { type NewSlide, newSlides } from "../slides.js";
import type { Holder } from "./parts.js";

/** What stands in words where the HTML that was sent goes. */
export const MARK = "";

const MARKED_ITEM = `<li>${MARK}</li>`;

/** Whether some HTML is items of a list. */
export const areItems = (html: string): boolean => /^\s*<li[\s>]/iu.test(html);

interface Rewritten extends Holder {
  /** What the slide holds now, with a mark where `sent` goes. */
  held: NewSlide["words"];
  /** HTML, as it was sent. */
  sent?: string;
}

/** Only one element, with those that it is in. */
const only = (elements: readonly SlideElement[], id: string | undefined): SlideElement[] =>
  elements.filter((one) => within([one]).some((inner) => inner.id === id)).map((one) => Object.assign({}, one, { children: only(one.children, id) }));

/** Reads a slide that has only one element, or only its notes, with the HTML that was sent in its place. */
const readBack = (draft: Draft, { id, elements, held, sent }: { id: string; elements: SlideElement[]; held: NewSlide["words"]; sent: string }): NewSlide[] => {
  const html = writeSlide({ slide: { ...draft.slide(id).slide, elements }, notes: held.notes }, { theme: draft.now.deck.theme, contents: held.contents });
  const filled = putAt(html, { mark: areItems(sent) ? MARKED_ITEM : MARK, field: "content.html", sent });
  return newSlides(readInto(draft, { html: filled.html, as: "slides", kept: id, replaced: new Set(within(elements).map((one) => one.id)), say: (fault) => faultIn(filled, fault) }));
};

/** Keeps the words of one element, and what they say of it: a size that all of them have may be its own. */
const keep = (draft: Draft, { id, element, was, now }: { id: string; element: string; was: readonly SlideElement[]; now: NewSlide }): void => {
  const { words } = draft.slide(id);
  const isIt = (one: SlideElement): boolean => one.id === element;
  const sets = was.filter(isIt).flatMap((one) => within(now.slide.elements).filter(isIt).map((read) => differenceIn(one, read)));
  draft.change(id, {
    ops: sets.filter((set) => Object.keys(set).length > 0).map((set) => ({ op: "set", root: "elements", id: element, set })),
    words: { ...words, contents: new Map([...words.contents, ...[...now.words.contents].filter(([held]) => held === element)]) },
  });
};

const shapeOf = (held: NewSlide["words"], id: string): string => Object.keys(held.contents.get(id) ?? {}).join();

/** Writes the words of an element or of some notes as HTML, reads that, and keeps what was read. So they are as HTML shows them. */
export const rewriteWords = (draft: Draft, { slide: id, element, held, sent = "" }: Rewritten): void => {
  const { slide, words } = draft.slide(id);
  const elements = only(slide.elements, element);
  for (const now of readBack(draft, { id, elements, held: { ...held, notes: element === undefined ? held.notes : [] }, sent })) {
    const [was, read] = [within(elements), within(now.slide.elements)];
    const isSame = was.length === read.length && was.every((one, at) => one.id === read[at]?.id && shapeOf(held, one.id) === shapeOf(now.words, one.id));
    if (!isSame) throw refusedFor("not_inline", `content.html: ${JSON.stringify(sent.slice(0, 60))} is more than words in a line. Beside a quoted item, <li> adds items. Elements go beside an element or take its place: send { element } in place of the words.`);
    if (element === undefined) draft.change(id, { words: { ...words, notes: now.words.notes } });
    else keep(draft, { id, element, was, now });
  }
};
