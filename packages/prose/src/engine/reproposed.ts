import type { LiveAuthor } from "@agentpages/protocol";
import type * as Y from "yjs";
import { freshId } from "../model/ids.js";
import { isWithin } from "../model/ranges.js";
import type { Cover } from "../model/schema.js";
import { type Span, spanIn, spansOf } from "../model/spans.js";
import { randomFrom } from "./digest.js";

/** Letters that are said to be copies of suggested ones, of which nothing tells any more what those read, and what is brought back with them. */
export interface Unproven {
  /** What a suggestion of someone else says of them. */
  span: Span;
  /** The same in a suggestion of who wrote them. */
  own: Cover;
  ids: readonly Y.ID[];
}

/** The entries of the suggestions of others that some letters are in. */
export const suggestedIn = (yjs: Y.Doc, [ids, by]: [readonly Y.ID[], LiveAuthor]): Span[] => {
  const spans = [...spansOf(yjs).values()].map(spanIn).filter(({ fields, over }) => over === null && fields.by !== undefined && fields.by !== by.id);
  const named = new Set(spans.filter(({ runs }) => ids.some(isWithin(runs))).map(({ fields }): unknown => fields.s));
  return spans.filter(({ fields }) => named.has(fields.s));
};

/** Says what a suggestion of someone else says as one of a person. It is the same one however many updates bring its letters. */
const ownOf = (yjs: Y.Doc, { id, name }: LiveAuthor): ((span: Span) => Cover) => {
  const taken = [...spansOf(yjs).values()].map(spanIn).filter(({ fields }) => fields.by !== id).map(({ fields }): unknown => fields.s);
  return ({ kind, fields }) => ({ kind, fields: { ...fields, s: freshId(new Set(taken), randomFrom(`${String(fields.s)}/${id}`)), by: id, name: name ?? null } });
};

/** Letters that nothing tells any more what they read, and the markers that came back with them. */
interface Back {
  letters: readonly Y.ID[];
  markers: readonly Y.ID[];
  by: LiveAuthor;
}

/** What others suggest of letters that came back, as suggestions of who wrote them. */
export const takenOver = (yjs: Y.Doc, { letters, markers, by }: Back): Unproven[] => {
  const [ids, own] = [letters.concat(markers), ownOf(yjs, by)];
  return suggestedIn(yjs, [letters, by])
    .map((span) => ({ span, own: own(span), ids: ids.filter(isWithin(span.runs)) }))
    .filter(({ ids: named }) => named.length > 0);
};
