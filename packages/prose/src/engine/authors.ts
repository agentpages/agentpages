import type { LiveAuthor, LiveBrought } from "@agentpages/protocol";
import * as Y from "yjs";
import { keyOf, lettersIn } from "../model/again.js";
import { type Home, homesIn } from "../model/homes.js";
import { idsIn, isWithin } from "../model/ranges.js";
import { isRecord } from "../model/schema.js";
import { isSameCover, type Span, spanIn, spansOf } from "../model/spans.js";
import { readOr, Unreadable, valid } from "../model/unreadable.js";
import { textOf } from "./fold.js";
import { freshIn } from "./writers.js";

/** An entry that proposes something in the name of someone else, and what the document said before: whether that suggestion is of that author, of which letters, and the spans of which blocks. */
export interface Attributed {
  span: Span;
  isKnown: boolean;
  isSaid: (id: Y.ID) => boolean;
  homes: readonly Home[];
}

const isSpan = (read: Span | Unreadable): read is Span => !(read instanceof Unreadable);

/** The entries among some values that are of suggestions. One that cannot be read is no claim: the merge refuses it. */
const suggestionsIn = (values: readonly unknown[]): Span[] =>
  values.filter((value) => isRecord(value) && value.by !== undefined).map((value) => readOr(() => valid(() => spanIn(value)))).filter(isSpan);

/** Whether two entries are of one suggestion of one author. */
const isOfSame = ({ fields: one }: Span, { fields: other }: Span): boolean => one.s === other.s && one.by === other.by && one.name === other.name;

/** Tells whether someone says an entry in their own name: the one they have now, or had when they said the suggestion. A suggestion is of who they are, whatever they are called. */
const isNamed =
  ({ id, name }: LiveAuthor, all: readonly Span[]) =>
  (span: Span): boolean =>
    span.fields.by === id && (span.fields.name === (name ?? null) || all.some((other) => isOfSame(other, span)));

/** The entries of a document that are of the suggestions that some others are of. No other entry is read. */
const ofSame = (yjs: Y.Doc, spans: readonly Span[]): Span[] => {
  const named = new Set(spans.map(({ fields }): unknown => fields.s));
  return suggestionsIn([...spansOf(yjs).values()].filter((value) => isRecord(value) && named.has(value.s)));
};

const isItem = (struct: Y.Item | Y.GC | Y.Skip): struct is Y.Item => struct instanceof Y.Item;

/** What an update proposes in another's name than its writer's, or adds to another's suggestion. */
export const namedIn = (yjs: Y.Doc, { update, by }: LiveBrought): Attributed[] => {
  const brought = suggestionsIn(freshIn(yjs, update).filter(isItem).flatMap(({ content }): unknown[] => content.getContent()));
  const all = ofSame(yjs, brought);
  const isOwn = isNamed(by, all);
  const others = new Set(all.filter(({ fields }) => fields.by !== by.id).map(({ fields }): unknown => fields.s));
  const named = brought.filter((span) => !isOwn(span) || others.has(span.fields.s));
  if (named.length === 0) return [];
  const homes = homesIn(textOf(yjs));
  return named.map((span) => {
    const same = all.filter((other) => isSameCover(other, span));
    return { span, homes, isKnown: all.some((other) => isOfSame(other, span)), isSaid: isWithin(same.flatMap(({ runs }) => runs)) };
  });
};

/** The letters that an entry names for the first time: neither its author said it of them before, nor of their block, whose marker may be another one by now. */
const unsaidIn = (text: Y.Text, { span, isSaid, homes }: Attributed): Y.ID[] => {
  const proposed = new Set<unknown>(homes.filter(({ spans }) => spans.some((other) => isSameCover(other, span))).map(({ key }) => key));
  const now = new Map(homesIn(text).map(({ id, key }) => [keyOf(id), key]));
  return span.runs.flatMap(idsIn).filter((id) => !isSaid(id) && !proposed.has(now.get(keyOf(id))));
};

/** What an entry in someone else's name says of letters that its author did not say it of. */
export interface Astray {
  span: Span;
  ids: readonly Y.ID[];
  /**
   * Whether an honest editor may have said it: who splits a block, joins two or undoes something says again what they
   * see of a block. Its author may have undone all of it since, and then nothing is left that tells. It is taken back,
   * not refused.
   */
  isRestated: boolean;
}

/** Whether a text has a letter or an atom of some id. */
const isLetterIn = (text: Y.Text): ((id: Y.ID) => boolean) => {
  const letters = new Set(lettersIn(text, ({ content }) => !(content instanceof Y.ContentType)).map(({ id }) => keyOf(id)));
  return (id) => letters.has(keyOf(id));
};

/** What some entries in someone else's name say that their author did not. */
export const astrayIn = (text: Y.Text, named: readonly Attributed[]): Astray[] => {
  if (named.length === 0) return [];
  const isLetter = isLetterIn(text);
  return named.map((each) => ({ each, ids: unsaidIn(text, each) })).map(({ each: { span, isKnown }, ids }) => ({ span, ids, isRestated: isKnown || !ids.some(isLetter) }));
};
