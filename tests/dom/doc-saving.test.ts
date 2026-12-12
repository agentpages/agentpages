import { runsIn } from "@agentpages/prose";
import { expect, test, vi } from "vitest";
import * as Y from "yjs";
import { answered, box, editing, MAX_UPDATE_BYTES, mounted, others, page, press, refused, reset, savedIn, selectBlock, told, type } from "../support/doc-editor.ts";
import { textAt, textIn } from "../support/body.ts";
import { inTurn } from "../support/store.ts";
import { write } from "../support/written.ts";

test("[REL-18] one save is on its way at a time, and what is typed meanwhile follows a moment after it", async () => {
  const editor = editing(["a|"]);
  const counts: number[] = [];
  const count = (milliseconds: number): void => {
    editor.timers.advance(milliseconds);
    counts.push(editor.sent.length);
  };
  await type(editor, "b");
  count(249);
  await type(editor, "c");
  count(1);
  await type(editor, "d");
  editor.flush();
  count(60_000);
  await answered(editor);
  count(249);
  count(1);
  await answered(editor);
  count(60_000);

  expect(counts).toStrictEqual([0, 1, 1, 1, 2, 2]);
  expect(savedIn(editor)).toBe("abcd");
});

test("[REL-18] what is saved at once is not saved again", async () => {
  const editor = editing(["a|"]);
  await type(editor, "b");
  editor.flush();
  editor.flush();
  await answered(editor);
  editor.timers.advance(60_000);
  await type(editor, "c");
  editor.timers.advance(250);

  expect(editor.sent).toHaveLength(2);
});

/** An editor in which `b` was typed after `a`, and is on its way. */
const saving = async (): Promise<ReturnType<typeof editing>> => {
  const editor = editing(["a|"]);
  await type(editor, "b");
  editor.flush();
  return editor;
};

test("[REL-16] [REL-18] a page that is read again while a save is on its way saves what was typed since after it", async () => {
  const editor = await saving();
  await type(editor, "c");
  reset(editor);
  editor.timers.advance(60_000);
  const early = editor.sent.length;
  await answered(editor);
  await type(editor, "d");
  editor.timers.advance(250);

  expect([early, editor.sent.length, savedIn(editor)]).toStrictEqual([1, 2, "abcd"]);
});

test("[REL-16] what was typed before a page was read again can be undone and done again", async () => {
  const editor = editing(["a|"]);
  await type(editor, "b");
  savedIn(editor);
  await answered(editor);
  reset(editor);
  press(editor, "Ctrl-z");
  const undone = page(editor);
  press(editor, "Ctrl-y");

  expect([undone, page(editor), savedIn(editor)]).toStrictEqual([["a|"], ["ab|"], "ab"]);
});

test("[REL-16] a person who may only read sees what others wrote before and after the page was read again", () => {
  const editor = mounted("read");
  write(textIn(editor.stored), ["a"]);
  reset(editor);
  textAt(textIn(editor.stored), 0).insert(1, "b");
  reset(editor);
  others(editor, (body) => { textAt(body, 0).insert(2, "c"); });

  expect(page(editor)).toStrictEqual(["|abc"]);
});

const long = (letter: string): string => letter.repeat(MAX_UPDATE_BYTES / 2);

const insert = ({ view }: ReturnType<typeof editing>, letters: string): void => {
  view.dispatch(view.state.tr.insertText(letters));
};

const answeredAll = (editor: ReturnType<typeof editing>, saves: number): Promise<unknown> =>
  inTurn(Array.from({ length: saves }), async () => {
    await answered(editor);
    editor.timers.advance(250);
  });

test("[LIVE-12] what is typed while a save is on its way is saved in updates the Store takes, oldest first", async () => {
  const editor = editing(["a|"]);
  insert(editor, "b");
  editor.flush();
  ["c", "d", "e", "f"].forEach((letter) => { insert(editor, long(letter)); });
  await answeredAll(editor, 4);
  const sizes = editor.sent.map(({ update }) => update.length);

  expect([sizes.length, sizes.every((size) => size <= MAX_UPDATE_BYTES), told(editor)]).toStrictEqual([4, true, ""]);
  expect(savedIn(editor)).toBe(`ab${["c", "d", "e", "f"].map(long).join("")}`);
});

test("[LIVE-12] as many updates as the Store takes at once are one save", async () => {
  const editor = editing(["a|"]);
  insert(editor, "b");
  editor.flush();
  Array.from({ length: 12 }, (_, at) => String(at % 10).repeat(MAX_UPDATE_BYTES / 10)).forEach((letters) => { insert(editor, letters); });
  await answeredAll(editor, 4);

  expect(editor.sent).toHaveLength(3);
});

test("[LIVE-12] one change that is larger than the Store takes is saved in updates that it takes, and undone at once", async () => {
  const editor = editing(["a|"]);
  insert(editor, "b".repeat(3 * MAX_UPDATE_BYTES));
  editor.timers.advance(250);
  await answeredAll(editor, 10);

  expect(editor.sent.map(({ update }) => update.length).filter((size) => size > MAX_UPDATE_BYTES)).toStrictEqual([]);
  expect(savedIn(editor)).toBe(`a${"b".repeat(3 * MAX_UPDATE_BYTES)}`);
  press(editor, "Ctrl-z");
  expect(page(editor)).toStrictEqual(["a|"]);
});

test("[REL-5] a save that could not be sent in time is made again, however often", async () => {
  const editor = editing(["a|"]);
  await type(editor, "b");
  await inTurn([1, 2, 3], async () => {
    editor.flush();
    await editor.sent.at(-1)?.answer({ ok: false, fault: { kind: "expired" } });
    reset(editor);
  });

  expect([editor.asked(), editor.stopped(), box(editor).getAttribute("contenteditable"), savedIn(editor)]).toStrictEqual([4, 3, "true", "ab"]);
});

test("[REL-20] a save that is refused is the last one, also when the page is read again", async () => {
  const editor = editing(["a|"]);
  await type(editor, "b");
  await refused(editor, "Forbidden");
  await type(editor, "c");
  editor.flush();
  reset(editor);
  editor.timers.advance(60_000);

  expect([editor.sent.length, page(editor)]).toStrictEqual([1, ["ab|"]]);
});

test("[REL-21] a page that is closed while a save is on its way saves nothing more", async () => {
  const editor = await saving();
  await type(editor, "c");
  editor.close();
  await answered(editor);
  editor.timers.advance(60_000);

  expect(editor.sent).toHaveLength(1);
});

test("[REL-34] a page whose host took it down is read only, and is not read again", async () => {
  const editor = await saving();
  await editor.sent.at(-1)?.answer({ ok: false, fault: { kind: "closed" } });

  expect([editor.asked(), box(editor).getAttribute("contenteditable")]).toStrictEqual([1, "false"]);
});

test("[REL-16] a page that is read again shows nothing of what the Store has no longer", () => {
  const editor = editing(["a|"]);
  const ben = new Y.Doc();
  Y.applyUpdate(ben, Y.encodeStateAsUpdate(editor.stored));
  textIn(ben).insert(0, "b");
  editor.follower().merge(Y.encodeStateAsUpdate(ben));
  const before = page(editor);
  reset(editor);

  expect([before, page(editor)]).toStrictEqual([["ba|"], ["a|"]]);
});

test("[REL-21] a page that is closed before its typing was saved saves nothing more", async () => {
  const editor = editing(["a|"]);
  await type(editor, "b");
  editor.close();
  editor.timers.advance(60_000);

  expect(editor.sent).toStrictEqual([]);
});

const compose = (editor: ReturnType<typeof editing>, ...steps: ("start" | "end")[]): void => {
  for (const step of steps) box(editor).dispatchEvent(new CompositionEvent(`composition${step}`));
};

test("[DOC-56] what others write waits for the last of characters composed one after another", () => {
  const editor = editing(["a|"]);
  compose(editor, "start", "end", "start");
  others(editor, (body) => { textAt(body, 0).insert(0, "b"); });
  editor.timers.advance(60_000);
  const meanwhile = page(editor);
  compose(editor, "end");
  editor.timers.advance(99);
  const early = page(editor);
  editor.timers.advance(1);

  expect([meanwhile, early, page(editor)]).toStrictEqual([["a|"], ["a|"], ["ba|"]]);
});

test("[DOC-56] what a person types is drawn once", async () => {
  const editor = editing(["a|"]);
  const drawn = vi.spyOn(editor.view, "updateState");
  await type(editor, "b");

  expect(drawn).toHaveBeenCalledTimes(1);
});

/** How many blocks of the text are read while something is done. */
const readsIn = (act: () => void): number => {
  const read = vi.spyOn(Y.Map.prototype, "entries");
  act();
  const count = read.mock.calls.length;
  read.mockRestore();
  return count;
};

test("[DOC-56] only the blocks that others changed are read again", () => {
  const editor = editing(["a", "b", "c", "d", "e"]);
  const [written, marked, styled, deleted] = [
    readsIn(() => { others(editor, (body) => { body.insert(4, "x"); }); }),
    readsIn(() => { others(editor, (body) => { runsIn(body)[3]?.marker?.set("depth", 1); }); }),
    readsIn(() => { others(editor, (body) => { body.format(4, 1, { bold: {} }); }); }),
    readsIn(() => { others(editor, (body) => { body.delete(6, 1); }); }),
  ];

  expect([written, marked, styled, deleted]).toStrictEqual([1, 1, 1, 1]);
});

test("[PROSE-19] a letter is written where the person typed it, beside others that are the same", () => {
  const editor = editing(["|aab"]);
  insert(editor, "a");
  others(editor, (body) => { body.insert(1, "x"); });

  expect(page(editor)).toStrictEqual(["a|axab"]);
});

test("[PROSE-13] [DOC-56] a divider that others put among the letters of a block parts them", () => {
  const editor = editing(["ab"]);
  others(editor, (body) => { body.insertEmbed(1, new Y.Map(Object.entries({ type: "divider", id: "d", depth: 0 }))); });

  expect(page(editor).map((line) => line.replace("|", ""))).toStrictEqual(["a", "---", "b"]);
});

test("[DOC-56] a divider stays selected when others change the blocks around it", () => {
  const editor = editing(["a", "---", "b"]);
  selectBlock(editor, 1);
  others(editor, (body) => {
    body.insert(0, "x");
    body.insert(body.length - 1, "y");
  });

  expect([page(editor), editor.view.state.selection.toJSON()]).toStrictEqual([["xa", "---", "by"], { type: "node", anchor: 4 }]);
});

test("[DOC-56] a block that others put in place of one of another type is shown", () => {
  const editor = editing(["a", "b", "c|"]);
  others(editor, (body) => {
    body.delete(2, 2);
    body.insertEmbed(2, new Y.Map([["type", "divider"], ["id", "d1"]]));
  });

  expect(page(editor)).toStrictEqual(["a", "---", "c|"]);
});

test("[DOC-56] a page with a block this editor does not know stays closed to typing when something is selected, and shows all once that is gone", async () => {
  const editor = editing(["a|", "b"]);
  others(editor, (body) => { body.insertEmbed(0, new Y.Map([["type", "chart"]])); });
  selectBlock(editor, 0);
  await type(editor, "x");
  const closed = [page(editor), told(editor)];
  others(editor, (body) => { body.insert(1, "new "); });
  others(editor, (body) => { body.delete(0, 1); });

  expect([closed, page(editor), told(editor)]).toStrictEqual([[["a", "b"], "This page is newer than its editor. Reload to write."], ["new a", "b"], ""]);
  expect(editor.sent).toStrictEqual([]);
});

test("[DOC-56] undo and redo are the editor's even when there is nothing to undo", () => {
  const editor = editing(["a|"]);

  expect([press(editor, "Ctrl-z"), press(editor, "Ctrl-y"), press(editor, "Ctrl-Shift-z"), page(editor)]).toStrictEqual([true, true, true, ["a|"]]);
});
