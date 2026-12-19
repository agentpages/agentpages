import * as Y from "yjs";
import { itemOf } from "./again.js";
import type { IdRun, Runs } from "./ranges.js";
import { rootsOf } from "./roots.js";
import type { Cover } from "./schema.js";
import { entryOf, isSameCover, type Over, type EntrySaid, type Span, spanIn, type Spanned, spannedIn, spansOf } from "./spans.js";
import { BARE, entryWritten, type YjsWrite } from "./writing.js";

/** The most runs of letters that one entry says something of. A change says it of more in several entries. */
const MOST_RUNS = 400;

/** A letter or a marker whose spans are not those it should have. */
export interface Respanned {
  id: Y.ID;
  gone: Spanned;
  come: Spanned;
}

/** The spans that are not among others. */
export const without = (spans: Spanned, others: Spanned): Spanned => spans.filter((span) => !others.some((other) => isSameCover(span, other)));

/** Letters in runs, as they follow each other for Yjs. */
const runsOf = (ids: readonly Y.ID[]): IdRun[] =>
  ids.reduce<IdRun[]>((runs, { client, clock }) => {
    const last = runs.at(-1);
    if (last?.client === client && last.to === clock) last.to += 1;
    else runs.push({ client, from: clock, to: clock + 1 });
    return runs;
  }, []);

/** What is left of a run when another one is taken out of it. */
const cut = (run: IdRun, { client, from, to }: IdRun): IdRun[] => {
  if (run.client !== client) return [run];
  return [{ ...run, to: Math.min(run.to, from) }, { ...run, from: Math.max(run.from, to) }].filter((left) => left.from < left.to);
};

/** Some letters and markers, and a span that they get or lose, or of which they are said that it is over. */
interface Covering {
  span: Cover;
  ids: readonly Y.ID[];
  over: Over;
}

/** What takes letters out of every entry that says they have a span, or that it is over. */
export const cutOut = (yjs: Y.Doc, { span, ids, over }: Covering): YjsWrite[] => {
  const [gone, spans] = [runsOf(ids), spansOf(yjs)];
  return [...spans.entries()].flatMap(([key, value]): YjsWrite[] => {
    const entry = spanIn(value);
    const runs = gone.reduce<readonly IdRun[]>((left, each) => left.flatMap((run) => cut(run, each)), entry.runs);
    if (entry.over !== over || !isSameCover(entry, span) || JSON.stringify(runs) === JSON.stringify(entry.runs)) return [];
    return [runs.length === 0 ? { bytes: BARE, act: () => { spans.delete(key); } } : entryWritten(spans, [key, entryOf({ ...entry, runs })])];
  });
};

/** Whether one run goes on where another ended. Yjs counts the entry that was written between them too. */
const isNext = (yjs: Y.Doc, [last, next]: [IdRun, IdRun]): boolean => {
  const isEntryBetween = next.from === last.to + 1 && itemOf(yjs, Y.createID(last.client, last.to))?.parentSub !== null;
  return last.client === next.client && (last.to === next.from || isEntryBetween);
};

const lastOf = (runs: Runs): IdRun => runs.reduce((_, run) => run);

/** The entry of this writer that says the same span of the letters before some others, and says it of those too. */
const extended = (yjs: Y.Doc, { runs: [first, ...more], ...said }: Span): [string, EntrySaid] | undefined => {
  const own = [...spansOf(yjs).entries()].filter(([key]) => key.startsWith(`${String(yjs.clientID)}.`));
  for (const [key, value] of own) {
    const entry = spanIn(value);
    const last = lastOf(entry.runs);
    if (entry.over !== said.over || !isSameCover(entry, said) || !isNext(yjs, [last, first])) continue;
    if (entry.runs.length + more.length <= MOST_RUNS) return [key, { ...entry, runs: [...entry.runs.slice(0, -1), { ...last, to: first.to }, ...more] }];
  }
  return undefined;
};

/** Runs in groups of at most as many as an entry says. */
const chunksOf = (runs: readonly IdRun[]): Runs[] => runs.flatMap((run, at): Runs[] => (at % MOST_RUNS === 0 ? [[run, ...runs.slice(at + 1, at + MOST_RUNS)]] : []));

/** What says of letters that they have a span, or that it is over. */
export const said = function* (yjs: Y.Doc, { span: { kind, fields }, ids, over }: Covering): Generator<YjsWrite> {
  for (const runs of chunksOf(runsOf(ids))) {
    const entered = { kind, fields, over, runs };
    const key = `${String(yjs.clientID)}.${String(Y.getState(yjs.store, yjs.clientID))}`;
    const [to, entry] = extended(yjs, entered) ?? [key, entered];
    yield entryWritten(spansOf(yjs), [to, entryOf(entry)]);
  }
};

/** What says of letters that they have a span, also where a decision ended it. */
export const covered = function* (yjs: Y.Doc, [span, ids]: [Cover, readonly Y.ID[]]): Generator<YjsWrite> {
  yield* cutOut(yjs, { span, ids, over: true });
  yield* said(yjs, { span, ids, over: null });
};

const isSuggesting = ({ kind }: Cover): boolean => kind !== "link" && kind !== "comment";

/**
 * What takes a span from letters. That of a suggestion is said to be over, so that it is whatever its author goes on to
 * write in the entry that says it.
 */
export const uncovered = (yjs: Y.Doc, [span, ids]: [Cover, readonly Y.ID[]]): Iterable<YjsWrite> =>
  isSuggesting(span) ? said(yjs, { span, ids, over: true }) : cutOut(yjs, { span, ids, over: null });

/** The spans that letters lose or get, each once with all its letters. */
export const lettersOf = <Of extends "gone" | "come">(changes: readonly (Pick<Respanned, "id"> & Record<Of, Spanned>)[], of: Of): [Cover, Y.ID[]][] => {
  const letters = new Map<string, [Cover, Y.ID[]]>();
  for (const [span, id] of changes.flatMap((change) => change[of].map((each) => [each, change.id] as const))) {
    const key = JSON.stringify([span.kind, span.fields]);
    const [, ids] = letters.get(key) ?? [span, []];
    ids.push(id);
    letters.set(key, [span, ids]);
  }
  return [...letters.values()];
};

/** Letters and markers that were just written, and the spans that they are to have. */
export interface Put {
  ids: readonly Y.ID[];
  covers: Spanned;
}

/** What says which spans new letters and markers have, but for those that they have as the letters they are written again for. */
export const putCovered = function* (yjs: Y.Doc, puts: readonly Put[]): Generator<YjsWrite> {
  const [rootOf, spansAt] = [rootsOf(yjs), spannedIn(yjs)];
  const changes = puts.flatMap(({ ids, covers }) => ids.map((id) => ({ id: rootOf(id), come: without(covers, spansAt(id)) })));
  for (const change of lettersOf(changes, "come")) yield* covered(yjs, change);
};
