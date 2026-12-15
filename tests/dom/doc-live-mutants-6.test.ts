import { linesOf, movePart, pairOn, passForYjs } from "../support/doc-pair.ts";
import { TextSelection } from "prosemirror-state";
import { afterEach, expect, test, vi } from "vitest";
import * as Y from "yjs";
import { linesIn } from "../support/body.ts";
import { type Typist } from "../support/doc-company.ts";
import { box, editing, mounted, others, press, reset, told } from "../support/doc-editor.ts";

const moveFirstToEnd = ({ opened }: Typist): void => {
  movePart(opened, { from: 0, size: opened.view.state.doc.child(0).nodeSize, side: "end" });
};

const moveFirstDown = ({ opened }: Typist): void => {
  opened.view.dispatch(opened.view.state.tr.setSelection(TextSelection.create(opened.view.state.doc, 2)));
  press(opened, "Shift-Alt-ArrowDown");
};

const insertAt = ({ opened: { view } }: Typist, [pos, text]: [number, string]): void => {
  view.dispatch(view.state.tr.insertText(text, pos));
};

const markerOf = (entries: Record<string, unknown>): Y.Map<unknown> => {
  const map = new Y.Map<unknown>();
  for (const [key, value] of Object.entries(entries)) map.set(key, value);
  return map;
};

const posOfText = (doc: { descendants: (fn: (node: { isText: boolean; text?: string | undefined }, pos: number) => void) => void }, target: string): number => {
  let found = -1;
  doc.descendants((node, pos) => {
    if (node.isText && node.text?.includes(target) === true) found = pos + node.text.indexOf(target);
  });
  return found;
};

const blockTypes = (doc: { children: readonly { type: { name: string } }[] }): string[] => doc.children.map(({ type }) => type.name);

const linkHrefs = (doc: { descendants: (fn: (node: { marks: readonly { type: { name: string }; attrs: Record<string, unknown> }[] }) => void) => void }): unknown[] => {
  const found: unknown[] = [];
  doc.descendants((node) => {
    for (const mark of node.marks) if (mark.type.name === "link") found.push(mark.attrs.href);
  });
  return found;
};

afterEach(() => {
  vi.restoreAllMocks();
});

test("[PROSE-19] [LIVE-18] undo splits edits at exact capture timeout and ignores remote edits during capture", async () => {
  const { doc, one } = await pairOn([{ text: "start" }], { seed: 11, maxUpdateBytes: 250 });
  passForYjs(1000);
  press(one.opened, "Ctrl-z");
  expect(linesOf(one)).toStrictEqual(["start"]);

  insertAt(one, [6, "a".repeat(40)]);
  passForYjs(500);
  insertAt(one, [6, "b".repeat(40)]);
  press(one.opened, "Ctrl-z");
  await doc.rest();
  expect(linesOf(one)).toStrictEqual([`start${"a".repeat(40)}`]);

  const remote = await pairOn([{ text: "base" }], { seed: 12, maxUpdateBytes: 250 });
  passForYjs(1000);
  insertAt(remote.one, [5, "1"]);
  insertAt(remote.two, [1, "x".repeat(220)]);
  await remote.doc.rest();
  passForYjs(100);
  insertAt(remote.one, [remote.one.opened.view.state.doc.content.size - 1, "2"]);
  press(remote.one.opened, "Ctrl-z");
  await remote.doc.rest();
  expect(linesOf(remote.one)).toStrictEqual([`${"x".repeat(220)}base`]);
});

test("[PROSE-19] [LIVE-18] undo merges edits at exact weight limit and resets accumulated weight after timeout", async () => {
  const exact = await pairOn([{ text: "x" }], { seed: 13, maxUpdateBytes: 282 });
  passForYjs(1000);
  insertAt(exact.one, [2, "a".repeat(25)]);
  insertAt(exact.one, [2, "b".repeat(25)]);
  const exactSpy = vi.spyOn(exact.one.opened.view, "dispatch");
  press(exact.one.opened, "Ctrl-z");
  expect([exactSpy.mock.calls.length, linesOf(exact.one)]).toStrictEqual([1, ["x"]]);

  const resetWeight = await pairOn([{ text: "x" }], { seed: 14, maxUpdateBytes: 282 });
  passForYjs(1000);
  insertAt(resetWeight.one, [2, "a".repeat(40)]);
  passForYjs(1000);
  insertAt(resetWeight.one, [2, "b".repeat(40)]);
  insertAt(resetWeight.one, [2, "c".repeat(10)]);
  const resetSpy = vi.spyOn(resetWeight.one.opened.view, "dispatch");
  press(resetWeight.one.opened, "Ctrl-z");
  expect([resetSpy.mock.calls.length, linesOf(resetWeight.one)]).toStrictEqual([1, [`x${"a".repeat(40)}`]]);
});

test("[PROSE-19] undo keeps unjoined stack items separate and restores earlier stack items after undoing a later one", async () => {
  const separate = await pairOn([{ markdown: "first\n\nsecond\n\nthird" }], { seed: 15 });
  passForYjs(1000);
  insertAt(separate.one, [6, " words"]);
  await separate.doc.rest();
  passForYjs(1000);
  moveFirstToEnd(separate.one);
  moveFirstDown(separate.two);
  await separate.doc.rest();
  passForYjs(1000);
  press(separate.one.opened, "Ctrl-z");
  await separate.doc.rest();
  expect(linesOf(separate.one)).toStrictEqual(["second", "first", "third"]);

  const restored = await pairOn([{ markdown: "first\n\nsecond\n\nthird" }], { seed: 16 });
  passForYjs(1000);
  moveFirstToEnd(restored.one);
  moveFirstDown(restored.two);
  await restored.doc.rest();
  passForYjs(1000);
  const undoAndRest = async (): Promise<void> => {
    await restored.doc.rest();
    passForYjs(1000);
    press(restored.one.opened, "Ctrl-z");
    await restored.doc.rest();
  };
  insertAt(restored.one, [7, "!"]);
  await undoAndRest();
  const { tr, doc } = restored.two.opened.view.state;
  const firstPos = doc.child(0).nodeSize;
  restored.two.opened.view.dispatch(tr.delete(firstPos, firstPos + doc.child(1).nodeSize));
  await undoAndRest();
  expect([linesOf(restored.one), linesIn(await restored.doc.stored())]).toStrictEqual([
    ["first", "second", "third"],
    ["first", "second", "third"],
  ]);
});

test("[DOC-27] [LIVE-18] remote edits in sibling table cells keep range selection, and removing a table end marker updates earlier blocks", async () => {
  const { doc, one, two } = await pairOn([{ markdown: "| a | mid | b |\n|---|---|---|\n| c | d | e |" }], { seed: 17 });
  const midStart = posOfText(one.opened.view.state.doc, "mid");
  one.opened.view.dispatch(one.opened.view.state.tr.setSelection(TextSelection.create(one.opened.view.state.doc, midStart, midStart + 3)));

  const aPos = posOfText(two.opened.view.state.doc, "a");
  const bPos = posOfText(two.opened.view.state.doc, "b");
  const twoTr = two.opened.view.state.tr.insertText("1", aPos + 1);
  two.opened.view.dispatch(twoTr.insertText("2", twoTr.mapping.map(bPos + 1)));
  await doc.rest();

  const { from, to } = one.opened.view.state.selection;
  expect(one.opened.view.state.doc.textBetween(from, to)).toBe("mid");

  const editor = mounted();
  others(editor, (body) => {
    body.insertEmbed(0, markerOf({ type: "table", id: "t1", header: true }));
    body.insertEmbed(1, markerOf({ type: "row", id: "r1" }));
    body.insertEmbed(2, markerOf({ type: "cell", column: "c1" }));
    body.insert(3, "hi");
    body.insertEmbed(5, markerOf({ type: "textblock", id: "p1", kind: "paragraph" }));
    body.insertEmbed(6, markerOf({ type: "end" }));
    body.insert(7, "after");
    body.insertEmbed(12, markerOf({ type: "textblock", id: "p2", kind: "paragraph" }));
  });
  reset(editor);
  expect(blockTypes(editor.view.state.doc)).toStrictEqual(["table", "textblock"]);

  others(editor, (body) => {
    body.delete(6, 1);
  });
  expect(blockTypes(editor.view.state.doc)).toStrictEqual(["end", "end", "end", "textblock", "textblock"]);
});

test("[LIVE-12] [LIVE-18] [DOC-27] size check accounts for ids completed on an inserted table", async () => {
  const { one } = await pairOn([{ text: "start" }], { seed: 18, maxUpdateBytes: 1550 });
  const { schema } = one.opened.view.state;
  const cells = Array.from({ length: 4 }, () => schema.node("cell", { column: null }, [schema.node("textblock", { id: null })]));
  const table = schema.node("table", { id: null, header: true }, [schema.node("row", { id: null }, cells)]);
  one.opened.view.dispatch(one.opened.view.state.tr.insert(0, table));
  expect([blockTypes(one.opened.view.state.doc), told(one.opened)]).toStrictEqual([
    ["textblock"],
    "That row is too large to be saved at once. Shorten it, or split its merged cells, and try again.",
  ]);
});

test("[DOC-7] [PROSE-19] link span observer skips own writes, removes the last remote link, and skips remote moves when no links exist", async () => {
  const local = editing(["|hello|"]);
  const linkMark = local.view.state.schema.mark("link", { href: "https://example.com" });
  const localSpy = vi.spyOn(local.view, "dispatch");
  local.view.dispatch(local.view.state.tr.addMark(1, 6, linkMark));
  expect(localSpy.mock.calls.length).toBe(1);

  const pair = await pairOn([{ markdown: "[hello](https://example.com)\n\nsecond" }], { seed: 19 });
  expect(linkHrefs(pair.one.opened.view.state.doc)).toStrictEqual(["https://example.com"]);
  pair.two.opened.view.dispatch(pair.two.opened.view.state.tr.removeMark(1, 6, pair.two.opened.view.state.schema.marks.link));
  await pair.doc.rest();
  expect(linkHrefs(pair.one.opened.view.state.doc)).toStrictEqual([]);

  const noLinks = await pairOn([{ markdown: "first\n\nsecond" }], { seed: 20 });
  const remoteSpy = vi.spyOn(noLinks.one.opened.view, "dispatch");
  moveFirstToEnd(noLinks.two);
  await noLinks.doc.rest();
  expect([remoteSpy.mock.calls.filter(([tr]) => tr.docChanged).length, linesOf(noLinks.one)]).toStrictEqual([1, ["second", "first"]]);
});

test("[LIVE-18] [DOC-27] caret stays behind its letter inside a loose table cell when others edit before it", () => {
  const editor = mounted();
  others(editor, (body) => {
    body.insert(0, "head");
    body.insertEmbed(4, markerOf({ type: "textblock", id: "p0", kind: "paragraph" }));
    body.insertEmbed(5, markerOf({ type: "table", id: "t1", header: true }));
    body.insert(6, "abcd");
    body.insertEmbed(10, markerOf({ type: "textblock", id: "p1", kind: "paragraph" }));
    body.insertEmbed(11, markerOf({ type: "end" }));
  });
  reset(editor);
  box(editor).focus();

  const abcdPos = posOfText(editor.view.state.doc, "abcd");
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, abcdPos + 2)));

  others(editor, (body) => {
    body.insert(0, "XX");
  });

  expect([editor.view.state.selection.empty, editor.view.state.selection.$from.parentOffset]).toStrictEqual([true, 2]);
});
