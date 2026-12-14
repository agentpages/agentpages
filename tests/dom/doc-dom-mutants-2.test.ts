import { TextSelection } from "prosemirror-state";
import { expect, test, vi } from "vitest";
import { attrsOf, box, editing, type Editor, idsIn, page, paste, press, selectBlock, spansOf, type } from "../support/doc-editor.ts";
import { posOf } from "../support/doc-tables.ts";

const slash = async (editor: Editor, command: string): Promise<void> => { await type(editor, `/${command}`); press(editor, "Enter"); };

const linkInput = ({ element }: Editor): HTMLInputElement => {
  const input = [...element.ownerDocument.querySelectorAll<HTMLInputElement>("[aria-label='Address or heading']")].find((el) => el.closest("[hidden]") === null);
  if (input === undefined) throw new Error("No link input.");
  return input;
};

const alignOf = (editor: Editor, at: number): unknown => attrsOf(editor, at).align ?? null;

const blockInput = ({ element }: Editor): HTMLInputElement => {
  const input = element.ownerDocument.querySelector<HTMLInputElement>("[role=dialog][aria-label=Block] input");
  if (input === null) throw new Error("No start input.");
  return input;
};

const submitLink = (editor: Editor, value: string): HTMLInputElement => {
  const input = linkInput(editor);
  input.value = value;
  input.dispatchEvent(new Event("input"));
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  return input;
};

test("[DOC-18] [DOC-19] [DOC-20] [DOC-21] slash inserts divider and toc at block depth, preserves non-empty or heading blocks, and avoids footnote id collisions", async () => {
  const indented = editing(["- a", "  b |"]);
  await slash(indented, "divider");
  expect(page(indented)).toStrictEqual(["- a", "  b ", "  ---", "  |"]);

  const middle = editing(["- a", "  |", "  c"]);
  await slash(middle, "divider");
  expect(page(middle)).toStrictEqual(["- a", "  ---", "  |", "  c"]);

  const between = editing(["- a", "  b |", "  c"]);
  await slash(between, "divider");
  expect(page(between)).toStrictEqual(["- a", "  b ", "  ---", "  |c"]);

  const heading = editing(["## |"]);
  await slash(heading, "toc");
  expect(page(heading)).toStrictEqual(["## ", "[toc]", "|"]);

  const noted = editing(["a |", "b"]);
  await slash(noted, "footnote");
  const firstId = String(attrsOf(noted, 2).id);
  const colliding = editing(["a |"]);
  colliding.view.dispatch(colliding.view.state.tr.setNodeAttribute(0, "id", firstId));
  await slash(colliding, "footnote");
  expect(colliding.view.state.doc.child(0).child(1).attrs.note).toBe(attrsOf(colliding, 1).id);
  expect(attrsOf(colliding, 1).id).not.toBe(firstId);
});

test("[DOC-21] [DOC-17] [DOC-15] Enter inserts newline in footnote, splits middle of toggle, and Ctrl-Enter ignores divider NodeSelection", () => {
  const foot = editing(["^ one|two"]);
  press(foot, "Enter");
  expect(page(foot)).toStrictEqual(["^ one\\n|two"]);

  const tog = editing(["v one|two", "  child"]);
  press(tog, "Enter");
  expect(page(tog)).toStrictEqual(["v one", "v |two", "  child"]);

  const div = editing(["a", "---", "b"]);
  selectBlock(div, 1);
  expect(press(div, "Ctrl-Enter")).toBe(false);
});

test("[DOC-4] highlight toggle handles partial, mixed-color, code, empty, and NodeSelection states", () => {
  const editor = editing(["|"]);
  paste(editor, { html: '<p><mark data-color="yellow">a</mark>b</p>' });
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, 1, 3)));
  press(editor, "Ctrl-Shift-h");
  expect(spansOf(editor, 0)).toStrictEqual([["ab", "highlight"]]);

  const plainFirst = editing(["|"]);
  paste(plainFirst, { html: '<p>a<mark data-color="yellow">b</mark></p>' });
  plainFirst.view.dispatch(plainFirst.view.state.tr.setSelection(TextSelection.create(plainFirst.view.state.doc, 1, 3)));
  press(plainFirst, "Ctrl-Shift-h");
  expect(spansOf(plainFirst, 0)).toStrictEqual([["ab", "highlight"]]);

  const mixed = editing(["|"]);
  paste(mixed, { html: '<p><mark data-color="yellow">a</mark><mark data-color="red">b</mark></p>' });
  mixed.view.dispatch(mixed.view.state.tr.setSelection(TextSelection.create(mixed.view.state.doc, 1, 3)));
  press(mixed, "Ctrl-Shift-h");
  expect(mixed.view.state.doc.child(0).children.map(({ marks }) => String(marks[0]?.attrs.color))).toStrictEqual(["yellow"]);

  const code = editing(["$ |ab|"]);
  press(code, "Ctrl-Shift-h");
  expect(spansOf(code, 0)).toStrictEqual([["ab"]]);

  const empty = editing(["a|b"]);
  press(empty, "Ctrl-Shift-h");
  expect(spansOf(empty, 0)).toStrictEqual([["ab"]]);

  const div = editing(["a", "---"]);
  selectBlock(div, 1);
  press(div, "Ctrl-Shift-h");
  expect(page(div)).toStrictEqual(["a", "---"]);
});

test("[DOC-76] moving blocks preserves attributes, depths, and selections", () => {
  const multi = editing(["a", "- |b", "- c|", "  - d", "e"]);
  press(multi, "Shift-Alt-ArrowDown");
  expect(page(multi)).toStrictEqual(["a", "e", "- |b", "- c|", "  - d"]);

  const overHolder = editing(["a|", "- b", "  - c", "  - d", "e"]);
  press(overHolder, "Shift-Alt-ArrowDown");
  expect(page(overHolder)).toStrictEqual(["- b", "  - c", "  - d", "a|", "e"]);

  const endHolder = editing(["a|", "- b", "  - c", "  - d"]);
  press(endHolder, "Shift-Alt-ArrowDown");
  expect(page(endHolder)).toStrictEqual(["- b", "  - c", "  - d", "a|"]);

  const mid = editing(["a", "b|c"]);
  press(mid, "Shift-Alt-ArrowUp");
  expect(page(mid)).toStrictEqual(["b|c", "a"]);

  const nodeSel = editing(["a", "---", "b"]);
  selectBlock(nodeSel, 1);
  press(nodeSel, "Shift-Alt-ArrowUp");
  expect([page(nodeSel), nodeSel.view.state.selection.from]).toStrictEqual([["---", "a", "b"], 0]);

  const overNested = editing(["- a", "  - b", "c|"]);
  press(overNested, "Shift-Alt-ArrowUp");
  expect(page(overNested)).toStrictEqual(["c|", "- a", "  - b"]);

  const acrossDepth = editing(["- a", "  ## b|"]);
  press(acrossDepth, "Shift-Alt-ArrowUp");
  expect([page(acrossDepth), attrsOf(acrossDepth, 0).level]).toStrictEqual([["## b|", "- a"], 2]);
});

test("[DOC-76] [DOC-9] [DOC-14] duplicating, aligning, and renumbering preserve attributes and skip non-textblocks", () => {
  const dup = editing(["### head|"]);
  press(dup, "Ctrl-d");
  expect([page(dup), idsIn(dup)[0] !== idsIn(dup)[1]]).toStrictEqual([["### head|", "### head"], true]);

  const aligned = editing(["a", "|b", "---", "c|"]);
  press(aligned, "Ctrl-Shift-e");
  expect([0, 1, 2, 3].map((at) => alignOf(aligned, at))).toStrictEqual([null, "center", null, "center"]);
  press(aligned, "Ctrl-Shift-l");
  expect([0, 1, 2, 3].map((at) => alignOf(aligned, at))).toStrictEqual([null, null, null, null]);
  selectBlock(aligned, 2);
  const beforeAlign = aligned.view.state.doc;
  press(aligned, "Ctrl-Shift-e");
  expect(aligned.view.state.doc).toBe(beforeAlign);

  const ordered = editing(["1. |a", "1. b|"]);
  press(ordered, "Ctrl-/");
  const input = blockInput(ordered);
  input.value = "5";
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
  expect([attrsOf(ordered, 0).start, attrsOf(ordered, 1).start]).toStrictEqual([5, null]);
});

const rect = (top: number, height: number): DOMRect =>
  ({ top, bottom: top + height, height, left: 0, right: 400, width: 400, x: 0, y: top, toJSON: () => ({}) });

const dragRow = async (editor: Editor, [row, x, y]: [number, number, number]): Promise<void> => {
  const dom = box(editor);
  vi.spyOn(dom, "getBoundingClientRect").mockReturnValue(rect(0, 300));
  [...dom.children].forEach((child, at) => {
    vi.spyOn(child, "getBoundingClientRect").mockReturnValue(rect(at * 30, 30));
  });
  const target = dom.children[row];
  if (target === undefined) throw new Error("No row.");
  const fromPoint = vi.spyOn(document, "elementFromPoint").mockReturnValue(target);
  const scrollBySpy = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
  try {
    dom.dispatchEvent(new MouseEvent("mousemove", { clientX: 50, clientY: row * 30 + 15, bubbles: true }));
    const handle = editor.element.querySelector<HTMLElement>("button[aria-label='Block menu']");
    if (handle === null) throw new Error("No drag handle.");
    handle.setPointerCapture = () => {};
    handle.dispatchEvent(Object.assign(new MouseEvent("pointerdown", { button: 0, clientX: 0, clientY: row * 30 + 15, bubbles: true }), { pointerId: 1 }));
    handle.dispatchEvent(Object.assign(new MouseEvent("pointermove", { clientX: x, clientY: y, bubbles: true }), { pointerId: 1 }));
    handle.dispatchEvent(Object.assign(new MouseEvent("pointerup", { clientX: x, clientY: y, bubbles: true }), { pointerId: 1 }));
    await Promise.resolve();
  } finally {
    fromPoint.mockRestore();
    scrollBySpy.mockRestore();
  }
};

test("[DOC-76] dragging a block horizontally at its edge deepens it in place, and dropping inside the run is a no-op", async () => {
  const editor = editing(["- a", "- b", "  - c", "- d"]);
  const staysDeep = async (drop: [number, number, number]): Promise<void> => {
    await dragRow(editor, drop);
    expect(page(editor)).toStrictEqual(["- a", "  - |b", "    - c", "- d"]);
  };
  await staysDeep([1, 40, 35]);
  const beforeSame = editor.view.state.doc;
  await staysDeep([1, 40, 35]);
  expect(editor.view.state.doc).toBe(beforeSame);
  await staysDeep([1, 26, 95]);
  expect(editor.view.state.doc).toBe(beforeSame);
  await staysDeep([1, 40, 65]);
  await dragRow(editor, [1, 0, 95]);
  expect(page(editor)).toStrictEqual(["- a", "- |b", "  - c", "- d"]);
});

test("[DOC-26] [DOC-7] formatting inside a table cell scopes to the cell and link preview resolves heading titles", () => {
  const editor = editing(["|", "tail"]);
  paste(editor, { html: "<table><tr><td><p>one</p><p>two</p><p>mid</p></td><td><p>three</p></td></tr></table>" });
  const p1 = posOf(editor, "one");
  const p2 = posOf(editor, "two");
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, p1, p2 + 3)));
  press(editor, "Ctrl-Shift-8");
  const cell0 = (): ReturnType<typeof editor.view.state.doc.child> => editor.view.state.doc.child(0).child(0).child(0);
  expect([cell0().child(0).attrs.kind, cell0().child(1).attrs.kind, cell0().child(2).attrs.kind]).toStrictEqual(["bullet", "bullet", "paragraph"]);

  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, p1, posOf(editor, "tail") + 2)));
  press(editor, "Ctrl-Alt-2");
  expect([cell0().child(0).attrs.kind, attrsOf(editor, 1).kind]).toStrictEqual(["bullet", "heading"]);

  const linked = editing(["## Risks", "|"]);
  paste(linked, { html: '<p><a href="#b1">go</a></p>' });
  linked.view.dispatch(linked.view.state.tr.setSelection(TextSelection.create(linked.view.state.doc, posOf(linked, "go") + 1)));
  expect(linked.element.ownerDocument.querySelector("[aria-label='Risks']")).not.toBeNull();
  linked.view.dispatch(linked.view.state.tr.delete(0, linked.view.state.doc.child(0).nodeSize));
  linked.view.dispatch(linked.view.state.tr.setSelection(TextSelection.create(linked.view.state.doc, posOf(linked, "go") + 1)));
  expect(linked.element.ownerDocument.querySelector("[aria-label='A heading that is gone']")).not.toBeNull();
});

test("[DOC-7] links merge adjacent matching spans, validate addresses, and insert or unlink from caret", () => {
  const editor = editing(["|"]);
  paste(editor, { html: '<p><a href="https://a.test">hi <b>there</b></a> x <a href="https://a.test">again</a><a href="https://b.test">other</a></p>' });
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, posOf(editor, "hi") + 1)));
  const removeBtn = editor.element.ownerDocument.querySelector<HTMLButtonElement>("button[aria-label='Remove link']");
  removeBtn?.click();
  expect(spansOf(editor, 0)).toStrictEqual([["hi "], ["there", "bold"], [" x "], ["again", "https://a.test"], ["other", "https://b.test"]]);

  const insertLink = editing(["a |"]);
  press(insertLink, "Ctrl-k");
  submitLink(insertLink, "  sub.a-b.io/p?q=1#h  ");
  expect(spansOf(insertLink, 0)).toStrictEqual([["a "], ["sub.a-b.io/p?q=1#h", "https://sub.a-b.io/p?q=1#h"]]);

  const bad = editing(["|see|"]);
  press(bad, "Ctrl-k");
  expect(submitLink(bad, "a/b@c.io").getAttribute("aria-invalid")).toBe("true");
  expect(submitLink(bad, "a:b@c.io").getAttribute("aria-invalid")).toBe("true");
  expect(submitLink(bad, "a@b/c.io").getAttribute("aria-invalid")).toBe("true");
  expect(submitLink(bad, "a@b").getAttribute("aria-invalid")).toBe("true");
  expect(submitLink(bad, "bad a@b.io").getAttribute("aria-invalid")).toBe("true");
  expect(submitLink(bad, "a@b.io bad").getAttribute("aria-invalid")).toBe("true");
  expect(submitLink(bad, "a b@c.io").getAttribute("aria-invalid")).toBe("true");
  expect(submitLink(bad, "a@b c.io").getAttribute("aria-invalid")).toBe("true");
  expect(submitLink(bad, "a@b.!").getAttribute("aria-invalid")).toBe("true");
  expect(submitLink(bad, "a.b/x y").getAttribute("aria-invalid")).toBe("true");
  expect(submitLink(bad, "a.b:8080/x").getAttribute("aria-invalid")).toBeNull();
  expect(spansOf(bad, 0)).toStrictEqual([["see", "https://a.b:8080/x"]]);

  const edges = editing(["|"]);
  paste(edges, { html: '<p>x <a href="https://a.test">hi</a> y</p>' });
  const atHi = posOf(edges, "hi");
  const checkEdge = (from: number, to = from): string => {
    edges.view.dispatch(edges.view.state.tr.setSelection(TextSelection.create(edges.view.state.doc, from, to)));
    press(edges, "Ctrl-k");
    return linkInput(edges).value;
  };
  expect([checkEdge(atHi - 1), checkEdge(atHi + 3), checkEdge(atHi), checkEdge(atHi + 1, atHi + 3)]).toStrictEqual(["", "", "https://a.test", ""]);

  const multiBlock = editing(["|a", "b|"]);
  press(multiBlock, "Ctrl-k");
  expect(linkInput(multiBlock).value).toBe("");
});
