import type { Attrs, Mark, Node } from "prosemirror-model";
import * as Y from "yjs";
import { isMarker, lettersIn, yjsOf } from "./again.js";
import { KIND, SPANS } from "./names.js";
import { type IdRun, lastUpTo, type Runs } from "./ranges.js";
import { rootsOf } from "./roots.js";
import { type Cover, isRecord, type SpanName, spans as shapes } from "./schema.js";
import { unreadable } from "./unreadable.js";

/**
 * What an entry says of the span of a suggestion: `true`, that a decision ended it and its letters stay, whoever else
 * says they have it, or `gone`, that a decision took them away. That changes no span. Null for one that says a span.
 */
export type Over = true | "gone" | null;

/** What an entry says of letters and markers, by their ids. */
export interface Span extends Cover {
  runs: Runs;
  over: Over;
}

/** The spans of some letters or of a marker. */
export type Spanned = readonly Cover[];

export const isSameCover = (one: Cover, other: Cover): boolean => JSON.stringify([one.kind, one.fields]) === JSON.stringify([other.kind, other.fields]);

const overIn = (value: unknown): Over => {
  if (value === undefined) return null;
  if (value === true || value === "gone") return value;
  throw unreadable(`over ${JSON.stringify(value)}`);
};

const RUN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.([1-9]\d*)$/u;

/** The spans of a document: a map. */
export const spansOf = (yjs: Y.Doc): Y.Map<unknown> => yjs.getMap(SPANS);

export const isSpanName = (name: unknown): name is SpanName => typeof name === "string" && Object.hasOwn(shapes.marks, name);

/** The spans among some marks. */
export const spansOn = (marks: readonly Mark[]): Spanned => marks.flatMap(({ type: { name: kind }, attrs: fields }) => (isSpanName(kind) ? [{ kind, fields }] : []));

const isSpanned = (value: unknown): value is Spanned => Array.isArray(value);

/** The spans of the marker of a block, a row, a cell or a table, as its node has them. */
export const coversOf = ({ attrs }: Node): Spanned => (isSpanned(attrs.spans) ? attrs.spans : []);

const runIn = (text: string): IdRun => {
  const match = RUN.exec(text);
  if (match === null) throw unreadable(`run ${text}`);
  const [client, from, length] = [Number(match[1]), Number(match[2]), Number(match[3])];
  return { client, from, to: from + length };
};

/** The runs that an entry says, the first and then the others. */
const runsIn = (text: string): Runs => [runIn(text.split(" ", 1).join()), ...text.split(" ").slice(1).map(runIn)];

/** Reads an entry. What its kind does not have, or has not a valid value, is an error. */
export const spanIn = (value: unknown): Span => {
  if (!isRecord(value)) throw unreadable(`span ${String(value)}`);
  const { [KIND]: kind, runs, over, ...given } = value;
  if (!isSpanName(kind)) throw unreadable(`span ${String(kind)}`);
  const stray = Object.keys(given).find((name) => !Object.hasOwn(shapes.marks[kind].spec.attrs ?? {}, name));
  if (stray !== undefined) throw unreadable(`field ${stray} on a ${kind}`);
  return { kind, fields: shapes.mark(kind, given).attrs, over: overIn(over), runs: runsIn(String(runs)) };
};

/** What an entry is written from: a span, and the runs it says it of. */
export type EntrySaid = Omit<Span, "runs"> & { runs: readonly IdRun[] };

/** An entry that says a span. */
export const entryOf = ({ kind, fields, runs, over }: EntrySaid): Attrs => ({
  [KIND]: kind,
  ...fields,
  ...(over === null ? {} : { over }),
  runs: runs.map(({ client, from, to }) => `${String(client)}.${String(from)}.${String(to - from)}`).join(" "),
});

/** Whether an item is an entry of a span that only new letters get from an editor: that of a thread they are typed in, or of their suggestion. */
export const isOfNew = (text: Y.Text, { parent, parentSub }: Y.Item): boolean => {
  const said = parentSub !== null && parent === spansOf(yjsOf(text)) ? spansOf(yjsOf(text)).get(parentSub) : undefined;
  return isRecord(said) && (said[KIND] === "ins" || said[KIND] === "comment") && said.over === undefined;
};

/** The letters of a client from a clock on, up to the next ones, and the spans they have. */
interface Stretch {
  from: number;
  spans: Spanned;
}

/** The spans that entries say of one letter: each once, and none that is over. */
const inForce = (said: readonly Span[]): Spanned =>
  said.filter((span, at) => span.over === null && !said.some((other, index) => isSameCover(span, other) && (other.over === true || (other.over === null && index > at)))).map(({ kind, fields }) => ({ kind, fields }));

const stretchesOf = (runs: readonly (IdRun & { span: Span })[]): Stretch[] => {
  const bounds = [...new Set(runs.flatMap(({ from, to }) => [from, to]))].toSorted((one, other) => one - other);
  return bounds.map((bound) => ({ from: bound, spans: inForce(runs.filter(({ from, to }) => from <= bound && bound < to).map(({ span }) => span)) }));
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

/** The thread of a span, if it is a comment. */
const threadOf = ({ kind, fields }: Cover): unknown[] => (kind === "comment" ? [fields.thread] : []);

/** Leaves a thread on the first marker that has it: two people who split and join a block at once can each have said it of another. */
const onFirst = (): ((spans: Spanned) => Spanned) => {
  const threads = new Set<unknown>();
  return (spans) => {
    const all = spans.filter((span) => !threadOf(span).some((thread) => threads.has(thread)));
    for (const thread of all.flatMap(threadOf)) threads.add(thread);
    return all;
  };
};

/** The places of a text where the spans of its letters and markers change, and those they have from there on. */
export const stretchesIn = (text: Y.Text): { at: number; spans: Spanned }[] => {
  if (text.doc === null || spansOf(yjsOf(text)).size === 0) return [];
  const [spansAt, markerSpans] = [spannedIn(yjsOf(text)), onFirst()];
  let last = NONE;
  return lettersIn(text).flatMap(({ id, at, letter }) => {
    const spans = isMarker({ letter }) ? markerSpans(spansAt(id)) : spansAt(id);
    if (spans === last) return [];
    last = spans;
    return [{ at, spans }];
  });
};
