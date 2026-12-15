import { proseModel } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { box, editing, type Editor, MAX_UPDATE_BYTES, press, reset, told } from "../support/doc-editor.ts";
import { answeredAll } from "../support/doc-saves.ts";
import { caretAfter, click } from "../support/doc-tables.ts";
import { editedIn, type Kept, mergedInto, readText, writtenAs } from "../support/prose-live.ts";

const row = (words: string): string => `| ${words} | x | y |`;

/** A table of so many rows between two paragraphs, which takes several saves. */
const large = (rows: number): string => ["before", "", row("top"), "|---|---|---|", ...Array.from({ length: rows }, (_each, at) => row(`r${String(at)}`)), "", "after"].join("\n");

/** The same table, where a merged cell holds each row and the next one together. */
const merged = (): Kept => {
  const store = writtenAs(large(90));
  const table = [...readText(store).matchAll(/^@(\w+) /gmu)][2]?.[1];
  editedIn(store, ...Array.from({ length: 45 }, (_each, at) => ({ op: "set", target: { blocks: [table], row: 2 * at + 2, col: 2 }, rowspan: 2 })));
  return store;
};

/** An editor of a document, and the same document as a Store has it. */
const opened = (store: Kept): { editor: Editor; store: Kept } => {
  const editor = editing([]);
  Y.applyUpdate(editor.stored, proseModel.state(store));
  reset(editor);
  box(editor).focus();
  return { editor, store };
};

/** Saves all that waits, and returns what the Store said was not whole, how many saves it took, and whether each fit. */
const saved = async ({ editor, store }: { editor: Editor; store: Kept }): Promise<{ notices: string[]; saves: number; fit: boolean }> => {
  const before = editor.sent.length;
  editor.timers.advance(250);
  await answeredAll(editor, 40);
  const updates = editor.sent.slice(before).map(({ update }) => update);
  const notices = updates.flatMap((update) => mergedInto(store, update)?.notices ?? []);
  return { notices, saves: updates.length, fit: updates.every(({ length }) => length <= MAX_UPDATE_BYTES) };
};

/** The document as the person sees it, and as the Store has it. */
const both = ({ editor: { view }, store }: { editor: Editor; store: Kept }): unknown[] => [view.state.doc.toJSON(), read(store)];

const read = (store: Kept): string => readText(store).replaceAll(/^@.*$/gmu, "");

/** Where the table begins, and where it ends. */
const tableIn = ({ view }: Editor): [number, number] => {
  const { doc } = view.state;
  const start = doc.child(0).nodeSize;
  return [start, start + doc.child(1).nodeSize];
};

const removed = (editor: Editor): void => {
  editor.view.dispatch(editor.view.state.tr.delete(...tableIn(editor)));
};

const moved = (editor: Editor): void => {
  const { tr, doc } = editor.view.state;
  tr.insert(doc.content.size, doc.child(1));
  editor.view.dispatch(tr.delete(...tableIn(editor)));
};

const rowsRemoved = (editor: Editor): void => {
  const [from, to] = tableIn(editor);
  const rows = editor.view.state.doc.child(1).children;
  const sizeOf = (some: typeof rows): number => some.reduce((sum, { nodeSize }) => sum + nodeSize, 0);
  editor.view.dispatch(editor.view.state.tr.delete(from + 1 + sizeOf(rows.slice(0, 3)), to - 1 - sizeOf(rows.slice(-3))));
};

const chosen = (...names: string[]): ((editor: Editor) => void) => (editor) => {
  caretAfter(editor, "r1");
  names.forEach((name) => { click(editor, name); });
};

const WHOLE = { notices: [], fit: true };

test.each([
  { name: "a table is removed", act: removed, saves: 3 },
  { name: "a table with merged cells is removed", act: removed, saves: 3, store: merged },
  { name: "a table is moved beside another", act: moved, saves: 2, store: () => writtenAs(`${large(90)}\n\n${large(91)}`) },
  { name: "rows are removed", act: rowsRemoved, saves: 2 },
  { name: "a column is added", act: chosen("Column menu", "Insert column left"), saves: 2 },
  { name: "a column is removed", act: chosen("Column menu", "Delete column"), saves: 2 },
])("[LIVE-12] [LIVE-18] [PROSE-46] when $name that is more than the Store takes at once, every save fits and leaves whole tables, and one undo takes all back", async ({ act, saves, store = () => writtenAs(large(90)) }) => {
  const page = opened(store());
  const start = both(page);
  act(page.editor);
  const done = await saved(page);
  const after = both(page);
  press(page.editor, "Ctrl-z");
  const undone = await saved(page);
  const back = both(page);
  press(page.editor, "Ctrl-y");
  const redone = await saved(page);

  expect([done, undone, redone]).toMatchObject([WHOLE, WHOLE, WHOLE]);
  expect(Math.max(done.saves, undone.saves)).toBeGreaterThan(saves - 1);
  expect([back, both(page)]).toStrictEqual([start, after]);
  expect(told(page.editor)).toBe("");
}, 60_000);

test("[LIVE-18] a row that is too large by itself is not moved, the person is told, and goes on writing", async () => {
  const page = opened(writtenAs(`${row("top")}\n|---|---|---|\n${row("w".repeat(MAX_UPDATE_BYTES))}`));
  const start = both(page);
  const { editor } = page;
  editor.view.dispatch(editor.view.state.tr.delete(0, editor.view.state.doc.child(0).nodeSize));
  const notice = told(editor);

  expect(both(page)).toStrictEqual(start);
  expect(notice).toMatch(/row is too large/u);
  caretAfter(editor, "top");
  editor.view.dispatch(editor.view.state.tr.insertText("!"));
  expect([told(editor), await saved(page)]).toMatchObject(["", WHOLE]);
  expect(read(page.store)).toContain("top!");
});
