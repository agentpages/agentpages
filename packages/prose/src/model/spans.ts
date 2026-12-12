import type { Attrs } from "prosemirror-model";
import * as Y from "yjs";
import { yjsOf, lastUpTo, lettersIn, rootsOf } from "./again.js";
import { KIND, SPANS } from "./names.js";
import { schema, SPAN_NAMES, type SpanName } from "./schema.js";
import { unreadable } from "./unreadable.js";

/** Some letters of a client, by their clocks from `from` up to `to`. */
export interface IdRun {
  client: number;
  from: number;
  to: number;
}

/** A mark that stays with its letters, by their ids. */
export interface Span {
  kind: SpanName;
  fields: Attrs;
  runs: IdRun[];
}

/** The marks of some letters that stay with them: their kinds and fields. */
export type Spanned = readonly Pick<Span, "kind" | "fields">[];

const RUN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.([1-9]\d*)$/u;

/** The spans of a document: a map. */
export const spansOf = (yjs: Y.Doc): Y.Map<unknown> => yjs.getMap(SPANS);

export const isSpanName = (name: unknown): name is SpanName => SPAN_NAMES.some((each) => each === name);

const isEntry = (value: unknown): value is Attrs => typeof value === "object" && value !== null && !Array.isArray(value);

const runIn = (text: string): IdRun => {
  const [client, from, length] = (RUN.exec(text) ?? []).slice(1).map(Number);
  if (client === undefined || from === undefined || length === undefined) throw unreadable(`run ${text}`);
  return { client, from, to: from + length };
};

/** Reads an entry. What its kind does not have, or has not a valid value, is an error. */
export const spanIn = (value: unknown): Span => {
  if (!isEntry(value)) throw unreadable(`span ${String(value)}`);
  const { [KIND]: kind, runs, ...fields } = value;
  if (!isSpanName(kind)) throw unreadable(`span ${String(kind)}`);
  const stray = Object.keys(fields).find((name) => !Object.hasOwn(schema.marks[kind].spec.attrs ?? {}, name));
  if (stray !== undefined) throw unreadable(`field ${stray} on a ${kind}`);
  schema.text(" ", [schema.mark(kind, fields)]).check();
  return { kind, fields, runs: String(runs).split(" ").map(runIn) };
};

/** An entry that says a span. */
export const entryOf = ({ kind, fields, runs }: Span): Attrs => ({
  [KIND]: kind,
  ...fields,
  runs: runs.map(({ client, from, to }) => `${String(client)}.${String(from)}.${String(to - from)}`).join(" "),
});

/** The letters of a client from a clock on, up to the next ones, and the spans they have. */
interface Stretch {
  from: number;
  spans: Spanned;
}

const stretchesOf = (runs: readonly (IdRun & { span: Span })[]): Stretch[] => {
  const bounds = [...new Set(runs.flatMap(({ from, to }) => [from, to]))].toSorted((one, other) => one - other);
  return bounds.map((bound) => ({ from: bound, spans: runs.filter(({ from, to }) => from <= bound && bound < to).map(({ span }) => span) }));
};

const NONE: Spanned = [];

/** Reads which spans each letter of a document has, the one that counts last. */
export const spannedIn = (yjs: Y.Doc): ((id: Y.ID) => Spanned) => {
  const entries = [...spansOf(yjs).entries()].toSorted(([one], [other]) => (one < other ? -1 : 1)).map(([, value]) => spanIn(value));
  const runs = entries.flatMap((span) => span.runs.map((run) => ({ ...run, span })));
  const clients = new Set(runs.map(({ client }) => client));
  const stretches = new Map([...clients].map((client) => [client, stretchesOf(runs.filter((run) => run.client === client))]));
  const rootOf = rootsOf(yjs);
  return (id) => {
    const { client, clock } = rootOf(id);
    return lastUpTo(stretches.get(client) ?? [], [clock, ({ from }) => from])?.spans ?? NONE;
  };
};

/** The places of a text where the spans of its letters change, and those they have from there on. */
export const stretchesIn = (text: Y.Text): { at: number; spans: Spanned }[] => {
  if (text.doc === null || spansOf(yjsOf(text)).size === 0) return [];
  const spansAt = spannedIn(yjsOf(text));
  let last = NONE;
  return lettersIn(text).flatMap(({ id, at }) => {
    const spans = spansAt(id);
    if (spans === last) return [];
    last = spans;
    return [{ at, spans }];
  });
};
