import type { Attrs } from "prosemirror-model";
import * as Y from "yjs";
import { yjsOf, lettersIn } from "./again.js";
import { KIND, SPANS } from "./names.js";
import { type IdRun, lastUpTo } from "./ranges.js";
import { rootsOf } from "./roots.js";
import { schema, SPAN_NAMES, type SpanName } from "./schema.js";
import { unreadable } from "./unreadable.js";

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

const SPAN_SET: ReadonlySet<unknown> = new Set(SPAN_NAMES);

export const isSpanName = (name: unknown): name is SpanName => SPAN_SET.has(name);

const isEntry = (value: unknown): value is Attrs => typeof value === "object" && value !== null && !Array.isArray(value);

const runIn = (text: string): IdRun => {
  const match = RUN.exec(text);
  if (match === null) throw unreadable(`run ${text}`);
  const [client, from, length] = [Number(match[1]), Number(match[2]), Number(match[3])];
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
  const map = spansOf(yjs);
  const entries = [...map.keys()].toSorted().map((key) => spanIn(map.get(key)));
  const runs = entries.flatMap((span) => span.runs.map((run) => ({ ...run, span })));
  const clients = new Set(runs.map(({ client }) => client));
  const stretches = new Map([...clients].map((client) => [client, stretchesOf(runs.filter((run) => run.client === client))]));
  const rootOf = rootsOf(yjs);
  return (id) => {
    const { client, clock } = rootOf(id);
    const list = stretches.get(client);
    return list === undefined ? NONE : (lastUpTo(list, [clock, ({ from }) => from])?.spans ?? NONE);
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
