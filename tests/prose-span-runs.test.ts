import { expect, test } from "vitest";
import * as Y from "yjs";
import { Transform } from "prosemirror-transform";
import { commentIn, textAt, writeEdit, writeIn } from "./support/body.ts";
import { blocksIn, schema, spansOf, TEXT } from "@agentpages/prose";

const [ANN, BEN] = [101, 202];

/** A document of one paragraph, and what types at its end as one client or the other. */
const paragraph = (): { yjs: Y.Doc; text: Y.Text; typed: (clients: readonly number[]) => void } => {
  const yjs = new Y.Doc();
  const text = yjs.getText(TEXT);
  writeIn(text, ["b1", ""]);
  const typed = (clients: readonly number[]): void => {
    for (const client of clients) {
      yjs.clientID = client;
      const letters = textAt(text, 0);
      letters.insert(letters.length, "x");
    }
  };
  return { yjs, text, typed };
};

/** Clients that take turns, so that each letter is a run of its own, Ann's first and last. */
const turns = (count: number): number[] => Array.from({ length: count }, (_, at) => (at % 2 === 0 ? ANN : BEN));

const runsIn = (entry: unknown): string => (typeof entry === "object" && entry !== null && "runs" in entry ? String(entry.runs) : "");

/** How many runs each entry of a document says, in the order of their keys. */
const runsPerEntry = (yjs: Y.Doc): number[] =>
  [...spansOf(yjs).entries()].toSorted(([one], [other]) => one.localeCompare(other)).map(([, entry]) => runsIn(entry).split(" ").length);

/** Ann says thread t1 of some letters of a paragraph. */
const annSays = ({ yjs, text }: ReturnType<typeof paragraph>, [from, to]: [number, number]): void => {
  yjs.clientID = ANN;
  commentIn(text, ["t1", from, to]);
};

/** A paragraph of letters that are each a run of their own, with a thread that Ann says of all of them. */
const commentedRuns = (count: number): ReturnType<typeof paragraph> => {
  const written = paragraph();
  written.typed(turns(count));
  annSays(written, [1, 1 + count]);
  return written;
};

test.each([
  [399, [399]],
  [400, [400]],
  [401, [400, 1]],
])("[PROSE-34] a thread on %i letters that are each a run of their own is said in entries of at most 400 runs", (count, entries) => {
  const { yjs } = commentedRuns(count);

  expect(runsPerEntry(yjs).toSorted((one, other) => other - one)).toStrictEqual(entries);
});

test.each<[number, number, [number, number], number[]]>([
  [199, 202, [200, 402], [400]],
  [199, 203, [200, 403], [203, 199]],
  [3, 6, [6, 9], [3, 3]],
])("[PROSE-34] a writer adds letters to its entry of a thread only when they follow its last ones, and while it stays within 400 runs: %i, then %i more", (...[first, then, more, entries]) => {
  const written = commentedRuns(first);
  written.typed(turns(then));
  annSays(written, more);

  expect(runsPerEntry(written.yjs).toSorted((one, other) => other - one)).toStrictEqual(entries);
});

test("[PROSE-34] [LIVE-17] an entry that someone else wrote under a writer's key, and that says a thread is over, takes no letters the writer says it of", () => {
  const { yjs, text, typed } = paragraph();
  typed([ANN, ANN]);
  yjs.clientID = BEN;
  spansOf(yjs).set(`${String(ANN)}.0`, { kind: "comment", thread: "t1", over: true, runs: `${String(ANN)}.0.1` });
  yjs.clientID = ANN;
  commentIn(text, ["t1", 2, 3]);

  expect(runsPerEntry(yjs)).toStrictEqual([1, 1]);
});

test("[PROSE-34] a writer takes a comment from letters by writing its entry without them, and leaves the entries that say it is over", () => {
  const { yjs, text, typed } = paragraph();
  typed([ANN, ANN, ANN]);
  commentIn(text, ["t1", 1, 4]);
  yjs.clientID = BEN;
  spansOf(yjs).set(`${String(BEN)}.9`, { kind: "comment", thread: "t1", over: true, runs: `${String(ANN)}.0.1` });
  spansOf(yjs).set(`${String(BEN)}.8`, { kind: "comment", thread: "t1", over: "gone", runs: `${String(ANN)}.1.1` });
  yjs.clientID = ANN;
  writeEdit(text, new Transform(schema.node("doc", null, blocksIn(text))).removeMark(1, 3, schema.marks.comment));

  expect(Object.fromEntries(spansOf(yjs).entries())).toStrictEqual({
    [`${String(BEN)}.9`]: { kind: "comment", thread: "t1", over: true, runs: `${String(ANN)}.0.1` },
    [`${String(BEN)}.8`]: { kind: "comment", thread: "t1", over: "gone", runs: `${String(ANN)}.1.1` },
    [`${String(ANN)}.3`]: { kind: "comment", thread: "t1", runs: `${String(ANN)}.0.1 ${String(ANN)}.2.1` },
  });
});
