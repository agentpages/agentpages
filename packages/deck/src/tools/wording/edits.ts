import type { DeckContent, DeckInserted, DeckQuote, DeckSide } from "@agentpages/protocol";
import type { ListItem, SlideWords } from "../../html/content.js";
import { inField, refusedFor } from "../refused.js";
import type { Bench } from "../targets.js";
import type { HeldWords } from "../../words/held.js";
import { type TextPlace, partsOf, withParts } from "./parts.js";
import { type Quoted, quotedIn } from "./quotes.js";
import { type WordRange, lookedLike, plainText, reworded, spliced } from "./runs.js";
import { areItems, MARK } from "./reading.js";
import { rewriteWords } from "./written.js";

const isBlank = (text: string): boolean => text.trim() === "";

const mustHoldWords = (content: DeckContent): void => {
  if (isBlank("html" in content ? content.html : content.text)) throw refusedFor("op_form", "content: it holds nothing. Delete the words, or send others.");
};

const hit = (bench: Bench, { quote, field }: { quote: DeckQuote; field: string }): Quoted => inField(field, () => quotedIn(bench, quote));

const textAt = ({ draft }: Bench, part: TextPlace): string => plainText(partsOf(draft.slide(part.slide).words, part)[part.at] ?? []);

/** Changes some letters of one text of an element or of some notes. */
export const changePart = (bench: Bench, { part, range, sent, change }: { part: TextPlace; range: WordRange; sent?: string; change: (words: SlideWords[]) => SlideWords[] }): void => {
  const { draft } = bench;
  const was = textAt(bench, part);
  const held = withParts(draft.slide(part.slide).words, { element: part.element, change: (words, at) => (at === part.at ? change(words) : words) });
  rewriteWords(draft, { ...part, held, ...(sent !== undefined && { sent }) });
  draft.trail.letters(part, { was, now: textAt(bench, part), ...range });
};

/** Writes some letters of a text anew. */
export const rewriteLetters = (bench: Bench, { part, range, content }: { part: TextPlace; range: WordRange; content: DeckContent }): void => {
  mustHoldWords(content);
  if ("html" in content) changePart(bench, { part, range, sent: content.html, change: (words) => spliced(words, { ...range, instead: [{ text: MARK }] }) });
  else changePart(bench, { part, range, change: (words) => reworded(words, { ...range, text: content.text }) });
};

const mustBeNoItems = (content: DeckContent): void => {
  if ("html" in content && areItems(content.html)) throw refusedFor("not_inline", "content.html: an item cannot take the place of words. Insert the <li> before or after the words of an item, and delete those that go.");
};

export const replaceWords = (bench: Bench, { target, content }: { target: DeckQuote; content: DeckContent }): void => {
  const found = hit(bench, { quote: target, field: "target" });
  mustBeNoItems(content);
  rewriteLetters(bench, { part: found, range: found, content });
};

/** How many items are in the one at a place, and follow it. */
const innerCount = (items: readonly ListItem[], at: number): number => {
  const depth = items[at]?.depth ?? 0;
  const next = items.slice(at + 1).findIndex((item) => item.depth <= depth);
  return next === -1 ? items.length - at - 1 : next;
};

const itemsOf = ({ contents }: HeldWords, element: string | undefined): ListItem[] => {
  const content = contents.get(element ?? "");
  return content !== undefined && "items" in content ? content.items : [];
};

const withItems = (held: HeldWords, { element = "", items }: { element: string | undefined; items: ListItem[] }): HeldWords => ({ ...held, contents: new Map([...held.contents, [element, { items }]]) });

const insertItems = ({ draft }: Bench, { found, isAfter, html }: { found: Quoted; isAfter: boolean; html: string }): void => {
  const { slide, element, at } = found;
  const { words } = draft.slide(slide);
  const items = itemsOf(words, element);
  const beside = items[at];
  if (beside === undefined) throw refusedFor("op_form", "content.html: an <li> goes beside the words of an item, and these are in no list.");
  const place = isAfter ? at + 1 + innerCount(items, at) : at;
  const made = { depth: beside.depth, ordered: beside.ordered, words: [{ text: MARK }] };
  rewriteWords(draft, { slide, element, sent: html, as: "items", held: withItems(words, { element, items: items.toSpliced(place, 0, made) }) });
  draft.trail.texts(found, { from: place, gone: 0, come: itemsOf(draft.slide(slide).words, element).length - items.length });
};

const insertInLine = (bench: Bench, { found, isAfter, content }: { found: Quoted; isAfter: boolean; content: DeckContent }): void => {
  const letter = isAfter ? found.to : found.from;
  const like = isAfter ? { from: found.to - 1, to: found.to } : { from: found.from, to: found.from + 1 };
  const made = (words: SlideWords[]): SlideWords => ("text" in content ? lookedLike(words, { ...like, text: content.text }) : { text: MARK });
  changePart(bench, { part: found, range: { from: letter, to: letter }, ...("html" in content && { sent: content.html }), change: (words) => spliced(words, { from: letter, to: letter, instead: [made(words)] }) });
};

export const insertWords = (bench: Bench, { at, side, content }: { at: DeckQuote; side: DeckSide; content: DeckInserted }): void => {
  if ("slides" in content || "section" in content) throw refusedFor("op_form", "content: slides and sections do not go beside words. Send html or text.");
  const found = hit(bench, { quote: at, field: "at" });
  if (side !== "before" && side !== "after") throw refusedFor("op_form", `side is "${side}", and beside words takes "before" or "after".`);
  mustHoldWords(content);
  const isAfter = side === "after";
  if ("html" in content && areItems(content.html)) insertItems(bench, { found, isAfter, html: content.html });
  else insertInLine(bench, { found, isAfter, content });
};

/** Takes an item out of a list. Those in it come up to its place. */
const withoutItem = (items: readonly ListItem[], at: number): ListItem[] => {
  const inner = innerCount(items, at);
  return items.flatMap((item, place) => (place === at ? [] : [place > at && place <= at + inner ? { ...item, depth: item.depth - 1 } : item]));
};

/** What a slide holds without one text of an element or of its notes, or nothing when the element would hold none. */
const withoutPart = (held: HeldWords, { element, at }: Quoted): HeldWords | undefined => {
  if (element === undefined) return { ...held, notes: held.notes.toSpliced(at, 1) };
  const items = itemsOf(held, element);
  return items.length > 1 ? withItems(held, { element, items: withoutItem(items, at) }) : undefined;
};

const isCell = ({ contents }: HeldWords, element: string | undefined): boolean => "rows" in (contents.get(element ?? "") ?? {});

export const removeWords = (bench: Bench, quote: DeckQuote): void => {
  const { draft } = bench;
  const found = hit(bench, { quote, field: "target" });
  const { words } = draft.slide(found.slide);
  const rest = spliced(partsOf(words, found)[found.at] ?? [], { ...found, instead: [] });
  if (!isBlank(plainText(rest)) || isCell(words, found.element)) {
    changePart(bench, { part: found, range: found, change: () => rest });
    return;
  }
  const held = withoutPart(words, found);
  if (held === undefined) throw refusedFor("op_form", `target: these are all the words of ${String(found.element)}. Delete the element with target { "element": "${String(found.element)}" } and its ifHash.`);
  rewriteWords(draft, { ...found, held });
  draft.trail.texts(found, { from: found.at, gone: 1, come: 0 });
};
