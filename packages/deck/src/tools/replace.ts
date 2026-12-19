import type { DeckOp } from "@agentpages/protocol";
import type { SlideElement } from "../elements/elements.js";
import { mustBeRead } from "./guard.js";
import { addSlides, type NewSlide, newSlides, withWords } from "./slides.js";
import { elementsFrom, type ReadElements, slidesFrom } from "./insert.js";
import { renamed, rekeyed } from "./making.js";
import { inField } from "./refused.js";
import { rewriteOps } from "./rewrite.js";
import { elementsIn, within } from "./snapshot.js";
import { type Bench, foundIn, namedIn } from "./targets.js";

type Replacing = Extract<DeckOp, { op: "replace" }>;

const idsOf = (elements: readonly SlideElement[]): Set<string> => new Set(within(elements).map(({ id }) => id));

/** Makes a slide another, with what its elements hold, and those that are gone or written anew. */
const rewrite = ({ draft }: Bench, { made: { id, slide, words }, gone }: { made: NewSlide; gone: ReadonlySet<string> }): void => {
  for (const element of gone) draft.trail.forget(element);
  inField("content.html", () => {
    draft.change(id, { ops: rewriteOps(draft.slide(id).slide, slide), words });
  });
};

const replaceSlide = (bench: Bench, { id, html }: { id: string; html: string }): void => {
  const { draft } = bench;
  const was = draft.slide(id);
  const gone = idsOf(was.slide.elements);
  const [first, ...more] = newSlides(slidesFrom(bench, { html, kept: id, replaced: gone }));
  if (first === undefined) return;
  if (was.words.notes.length > 0 && first.words.notes.length === 0) draft.notices.add(`This dropped the notes of ${id}. To keep them, send them in an <aside> in its <section>.`);
  rewrite(bench, { made: first, gone });
  if (more.length > 0) addSlides(draft, { slides: more, at: { side: "after", of: id } });
};

/** What was read, in which the first element of a kind that has no id of its own is the one that is replaced. */
const keeping = (element: SlideElement, { elements, contents, notes, unnamed }: ReadElements): Omit<ReadElements, "unnamed"> => {
  const heir = within(elements).some(({ id }) => id === element.id) ? undefined : elements.find(({ id, kind }) => kind === element.kind && unnamed.has(id));
  const names = new Map(heir === undefined ? [] : [[heir.id, element.id]]);
  return { elements: renamed(names, elements), contents: rekeyed(names, contents), notes };
};

/** Elements in which others stand in the place of one. */
const swapped = (elements: readonly SlideElement[], { id, others }: { id: string; others: readonly SlideElement[] }): SlideElement[] =>
  elements.flatMap((one) => (one.id === id ? others : [{ ...one, children: swapped(one.children, { id, others }) }]));

const replaceElement = (bench: Bench, { id, html }: { id: string; html: string }): void => {
  const { draft } = bench;
  const { slide: on, element } = foundIn(elementsIn(draft.now), id);
  const { slide, words } = draft.slide(on);
  const { elements: others, contents, notes } = keeping(element, elementsFrom(bench, { html, replaced: idsOf([element]) }));
  const now = { ...slide, elements: swapped(slide.elements, { id, others }) };
  const replaced = idsOf([element]);
  const left = { notes: words.notes, contents: new Map([...words.contents].filter(([held]) => !replaced.has(held))) };
  rewrite(bench, { made: { id: on, slide: now, words: withWords(left, { contents, notes }) }, gone: replaced });
};

/** Writes a slide or an element anew from HTML. */
export const replace = (bench: Bench, { target, html, guard }: { target: { slide: string } | { element: string }; html: string; guard: Pick<Replacing, "ifHash" | "force"> }): void => {
  const named = namedIn(bench, target);
  mustBeRead(bench, { named, guard });
  if ("slide" in target) replaceSlide(bench, { id: target.slide, html });
  else replaceElement(bench, { id: target.element, html });
};
