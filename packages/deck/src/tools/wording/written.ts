import type { SlideElement } from "../../elements/elements.js";
import type { Draft } from "../draft.js";
import { differenceIn } from "../making.js";
import { within } from "../snapshot.js";
import type { NewSlide } from "../slides.js";
import { readWords, type SentWords } from "./reading.js";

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

/** Writes the words of an element or of some notes as HTML, reads that, and keeps what was read. So they are as HTML shows them. */
export const rewriteWords = (draft: Draft, rewritten: SentWords): void => {
  const { slide: id, element } = rewritten;
  const { words } = draft.slide(id);
  for (const { was, now } of readWords(draft, rewritten)) {
    if (element === undefined) draft.change(id, { words: { ...words, notes: now.words.notes } });
    else keep(draft, { id, element, was, now });
  }
};
