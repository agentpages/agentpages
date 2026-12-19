import type { DeckQuote } from "@agentpages/protocol";
import { likestIn, quoteIn } from "@agentpages/prose";
import { Refused } from "@agentpages/things";
import { viewOf } from "../read.js";
import { refusedFor } from "../refused.js";
import { elementsIn, type Snapshot, within } from "../snapshot.js";
import { type Bench, foundIn } from "../targets.js";
import { type Holder, holdersIn, type TextPlace, partsOf } from "./parts.js";
import { type WordRange, plainText } from "./runs.js";

/** Where quoted words are. */
export interface Quoted extends TextPlace, WordRange {}

interface Text extends TextPlace {
  text: string;
}

const textsOf = (snapshot: Snapshot, { slide, element }: Holder): string[] => {
  const open = snapshot.slides.get(slide);
  return open === undefined ? [] : partsOf(open.words, { element }).map(plainText);
};

/** The elements that are looked in: one with all that is in it, those of a slide, or all. */
const isIn = (snapshot: Snapshot, id: string | undefined): ((holder: Holder) => boolean) => {
  if (id === undefined) return () => true;
  if (snapshot.slides.has(id)) return ({ slide }) => slide === id;
  const inside = new Set(within([foundIn(elementsIn(snapshot), id).element]).map((one) => one.id));
  return ({ element }) => element !== undefined && inside.has(element);
};

const textsIn = (snapshot: Snapshot, id: string | undefined): Text[] =>
  holdersIn(snapshot).filter(isIn(snapshot, id)).flatMap((holder) => textsOf(snapshot, holder).map((text, at) => Object.assign({}, holder, { at, text })));

const placesIn = (snapshot: Snapshot, { find, within: id }: DeckQuote): (Quoted & { text: string })[] => {
  const texts = textsIn(snapshot, id);
  return quoteIn(texts.map(({ text }) => text), find).flatMap(({ at, from, to }) => texts.slice(at, at + 1).map((one) => Object.assign({}, one, { from, to })));
};

/** Where some words are after other ops, or nothing when one of those changed them. */
const carried = ({ draft }: Bench, place: Quoted & { text: string }): Quoted | undefined => {
  const { now, trail } = draft;
  const slide = place.element === undefined ? place.slide : (elementsIn(now).get(place.element)?.slide ?? "");
  const found = trail.follow(place);
  const text = found && textsOf(now, { ...place, slide })[found.at]?.slice(found.from, found.to);
  return text === place.text.slice(place.from, place.to) ? { ...place, ...found, slide } : undefined;
};

const AROUND = 24;

const lineOf = ({ slide, element, text, from, to }: Quoted & { text: string }): string =>
  `@${element ?? `${slide} notes`} "${from <= AROUND ? "" : "…"}${text.slice(Math.max(0, from - AROUND), to + AROUND)}${to + AROUND >= text.length ? "" : "…"}"`;

const MOST_PLACES = 8;

/** The one of some places that a quote is of. */
const oneOf = (places: readonly (Quoted & { text: string })[], { find, nth }: DeckQuote): Quoted & { text: string } => {
  const place = places[(nth ?? 1) - 1];
  if (place !== undefined && (nth !== undefined || places.length === 1)) return place;
  const lines = places.slice(0, MOST_PLACES).map((one, at) => `nth ${String(at + 1)} ${lineOf(one)}`);
  const current = [...lines, ...(places.length > MOST_PLACES ? [`and ${String(places.length - MOST_PLACES)} more`] : [])].join("\n");
  const message = `${JSON.stringify(find)} is there ${String(places.length)} times, as \`current\` shows. Send nth, 1 to ${String(places.length)}, the id of a slide or an element as within, or a longer quote.`;
  throw new Refused({ error: "InvalidParams", code: "find_repeats", current, message });
};

const noneOf = (snapshot: Snapshot, { find, within: id }: DeckQuote): Refused => {
  const texts = textsIn(snapshot, id);
  const like = likestIn(texts.map(({ text }) => text), find).flatMap((at) => texts.slice(at, at + 1));
  const hits = viewOf(snapshot, { kind: "search", text: find });
  const isShown = hits.startsWith("@");
  const current = isShown ? hits : like.map((one) => lineOf({ ...one, from: 0, to: one.text.length })).join("\n");
  const reason = isShown ? "It is there as `current` says, but in no text alone. Quote words of one item or cell, and replace a chart or a drawing whole" : "Quote the words as they are, without tags";
  return new Refused({ error: "Conflict", code: "find_none", message: `No text, item, cell or notes ${id === undefined ? "" : `in ${id} `}have ${JSON.stringify(find)}. ${reason}.`, ...(current !== "" && { current }) });
};

const isThere = (snapshot: Snapshot, id: string | undefined): boolean => id === undefined || snapshot.slides.has(id) || elementsIn(snapshot).has(id);

/** Where quoted words are now. They are those of the deck before the first op, or else those that an op of the edit wrote. */
export const quotedIn = (bench: Bench, quote: DeckQuote): Quoted => {
  const { was, draft: { now } } = bench;
  const before = isThere(was, quote.within) ? placesIn(was, quote) : [];
  const still = before.length === 0 ? undefined : carried(bench, oneOf(before, quote));
  if (still !== undefined) return still;
  const places = placesIn(now, quote);
  if (places.length > 0) return oneOf(places, quote);
  if (before.length === 0) throw noneOf(now, quote);
  throw refusedFor("overlap", `An earlier op of this edit changed ${JSON.stringify(quote.find)}. Quote the words as that op leaves them, or do both in one op.`);
};
