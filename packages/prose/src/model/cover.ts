import type { Mark, Node } from "prosemirror-model";
import * as Y from "yjs";
import { idsAt, itemOf, yjsOf } from "./again.js";
import { startOf } from "./flat.js";
import { lengthOf, piecesOf } from "./pieces.js";
import type { IdRun } from "./ranges.js";
import { rootsOf } from "./roots.js";
import { entryOf, isSpanName, type Span, spanIn, type Spanned, spannedIn, spansOf } from "./spans.js";
import { blocksBetween } from "./between.js";
import { BARE, entryWritten, type YjsWrite } from "./writing.js";

type Cover = Spanned[number];

/** A letter whose spans are not those it should have. */
interface Change {
  id: Y.ID;
  gone: Spanned;
  come: Spanned;
}

const isSame = (one: Cover, other: Cover): boolean => JSON.stringify([one.kind, one.fields]) === JSON.stringify([other.kind, other.fields]);

const without = (spans: Spanned, others: Spanned): Spanned => spans.filter((span) => !others.some((other) => isSame(span, other)));

const coverIn = ({ type: { name: kind }, attrs: fields }: Mark): Spanned => (isSpanName(kind) ? [{ kind, fields }] : []);

/** The spans that each place of some blocks should have: those of its letter, and none for a marker. */
const wantedIn = (blocks: readonly Node[]): Spanned[] =>
  piecesOf(blocks).flatMap((piece) => {
    const letters = piece.node.children.flatMap(({ marks, nodeSize }) => Array.from({ length: nodeSize }, () => marks.flatMap(coverIn)));
    return Array.from({ length: lengthOf(piece) }, (_each, at) => letters[at] ?? []);
  });

const changesIn = (text: Y.Text, [at, blocks]: [number, readonly Node[]]): Change[] => {
  const yjs = yjsOf(text);
  const [wanted, spansAt, rootOf] = [wantedIn(blocks), spannedIn(yjs), rootsOf(yjs)];
  return idsAt(text, [at, startOf(blocks)])
    .map((id, offset) => [rootOf(id), spansAt(id), wanted[offset] ?? []] as const)
    .map(([id, has, wants]) => ({ id, gone: without(has, wants), come: without(wants, has) }))
    .filter(({ gone, come }) => gone.length + come.length > 0);
};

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
  if (run.client !== client || to <= run.from || run.to <= from) return [run];
  return [{ ...run, to: from }, { ...run, from: to }].filter((left) => left.from < left.to);
};

/** What takes letters out of every entry that says they have a span. */
const uncovered = (yjs: Y.Doc, [span, ids]: [Cover, readonly Y.ID[]]): YjsWrite[] => {
  const [gone, spans] = [runsOf(ids), spansOf(yjs)];
  return [...spans.entries()].flatMap(([key, value]): YjsWrite[] => {
    const entry = spanIn(value);
    const runs = gone.reduce((left, each) => left.flatMap((run) => cut(run, each)), entry.runs);
    if (!isSame(entry, span) || JSON.stringify(runs) === JSON.stringify(entry.runs)) return [];
    return [runs.length === 0 ? { bytes: BARE, act: () => { spans.delete(key); } } : entryWritten(spans, [key, entryOf({ ...entry, runs })])];
  });
};

/** Whether one run goes on where another ended. Yjs counts the entry that was written between them too. */
const isNext = (yjs: Y.Doc, [last, next]: [IdRun, IdRun]): boolean => {
  const isEntryBetween = next.from === last.to + 1 && itemOf(yjs, Y.createID(last.client, last.to))?.parentSub !== null;
  return last.client === next.client && (last.to === next.from || isEntryBetween);
};

/** The entry of this writer that says the same span of the letters before some others, and says it of those too. */
const extended = (yjs: Y.Doc, { kind, fields, runs: [first, ...more] }: Span): [string, Span] | undefined => {
  const own = [...spansOf(yjs).entries()].filter(([key]) => key.startsWith(`${String(yjs.clientID)}.`));
  for (const [key, value] of own) {
    const entry = spanIn(value);
    const last = entry.runs.at(-1);
    if (first === undefined || last === undefined || !isSame(entry, { kind, fields }) || !isNext(yjs, [last, first])) continue;
    return [key, { ...entry, runs: [...entry.runs.slice(0, -1), { ...last, to: first.to }, ...more] }];
  }
  return undefined;
};

/** What says of letters that they have a span. */
const covered = (yjs: Y.Doc, [{ kind, fields }, ids]: [Cover, readonly Y.ID[]]): YjsWrite => {
  const span = { kind, fields, runs: runsOf(ids) };
  const [key, entry] = extended(yjs, span) ?? [`${String(yjs.clientID)}.${String(Y.getState(yjs.store, yjs.clientID))}`, span];
  return entryWritten(spansOf(yjs), [key, entryOf(entry)]);
};

/** The spans that letters lose or get, each once with all its letters. */
const lettersOf = (changes: readonly Change[], of: "gone" | "come"): [Cover, Y.ID[]][] => {
  const letters = new Map<string, [Cover, Y.ID[]]>();
  for (const [span, id] of changes.flatMap((change) => change[of].map((each) => [each, change.id] as const))) {
    const key = JSON.stringify([span.kind, span.fields]);
    const [, ids] = letters.get(key) ?? [span, []];
    ids.push(id);
    letters.set(key, [span, ids]);
  }
  return [...letters.values()];
};

const hasSpan = (blocks: readonly Node[]): boolean => piecesOf(blocks).some(({ node }) => node.children.some(({ marks }) => marks.some(({ type }) => isSpanName(type.name))));

/**
 * What says which letters have which spans, once a change of a document is in its text and its moves are said: only of
 * the blocks it touched, and only what is not said already.
 */
export const spansWritten = function* (text: Y.Text, [was, now]: [Node, Node]): Generator<YjsWrite> {
  const between = blocksBetween(was, now);
  if (between === null || !between.blocks.some(hasSpan)) return;
  const [yjs, { first, blocks: [, after] }] = [yjsOf(text), between];
  const changes = changesIn(text, [startOf(now.children.slice(0, first)), after]);
  for (const change of lettersOf(changes, "gone")) yield* uncovered(yjs, change);
  for (const change of lettersOf(changes, "come")) yield covered(yjs, change);
};
