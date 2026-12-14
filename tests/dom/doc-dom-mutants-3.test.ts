import { passForYjs } from "../support/doc-company.ts";
import { insertBlocks, schema, spansOf as yjsSpansOf, yjsOf } from "@agentpages/prose";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { box, editing, type Editor, others, page, paste, press, savedIn, spansOf, told } from "../support/doc-editor.ts";
import { posOf } from "../support/doc-tables.ts";

const paragraph = (id: string, text: string): ReturnType<typeof schema.nodeFromJSON> =>
  schema.nodeFromJSON({ type: "textblock", attrs: { id, depth: 0, kind: "paragraph" }, content: [{ type: "text", text }] });

test("[PROSE-19] caret at offset 0 of a block or table cell stays with its block when others insert a block before it", () => {
  const editor = editing(["a", "|b"]);
  others(editor, (body) => {
    insertBlocks(body, [2, [paragraph("other1", "new")]]);
    body.insert(6, "X");
  });
  expect(page(editor)).toStrictEqual(["a", "new", "|Xb"]);

  const tabled = editing(["|"]);
  paste(tabled, { html: "<table><tr><td><p>cell</p></td></tr></table>" });
  const cellStart = posOf(tabled, "cell");
  tabled.view.dispatch(tabled.view.state.tr.setSelection(TextSelection.create(tabled.view.state.doc, cellStart)));
  others(tabled, (body) => {
    insertBlocks(body, [0, [paragraph("above1", "above")]]);
  });
  expect(tabled.view.state.selection.$from.parent.textContent).toBe("cell");
  expect(tabled.view.state.selection.$from.parentOffset).toBe(0);

  const ended = editing(["a|"]);
  others(ended, (body) => {
    body.insertEmbed(0, new Y.Map([["type", "end"]]));
  });
  expect(box(ended).querySelector("div[hidden]")?.getAttribute("hidden")).toBe("");
});

test("[REL-20] [DOC-56] unreadable document stays foreign when others update spans, and oversized paste reports status", () => {
  const editor = editing(["a|"]);
  others(editor, (body) => {
    body.insertEmbed(0, new Y.Map([["kind", "future-block"], ["id", "unk1"]]));
  });
  others(editor, (body) => {
    yjsSpansOf(yjsOf(body)).set("s1", new Y.Map([["mark", "bold"]]));
  });
  editor.view.dispatch(editor.view.state.tr.insertText("z"));
  expect(page(editor)).toStrictEqual(["a|"]);
  expect(told(editor)).not.toBe("");

  const large = editing(["|"]);
  paste(large, { html: `<table><tr>${"<td>x</td>".repeat(400)}</tr></table>` });
  expect(told(large)).not.toBe("");
});

test("[DOC-56] [PROSE-19] joined large edits within 500ms undo and redo together beside others, leaving earlier edits intact", () => {
  const editor = editing(["|"]);
  passForYjs(1000);
  editor.view.dispatch(editor.view.state.tr.insertText("first "));
  passForYjs(1000);
  editor.view.dispatch(editor.view.state.tr.insertText("a".repeat(12_000)));
  editor.view.dispatch(editor.view.state.tr.insertText("b".repeat(12_000)));
  editor.view.dispatch(editor.view.state.tr.insertText("c".repeat(12_000)));
  savedIn(editor);
  others(editor, (body) => {
    body.insert(0, "theirs ");
  });

  press(editor, "Ctrl-z");
  expect(editor.view.state.doc.textContent).toBe("theirs first ");

  others(editor, (body) => {
    body.insert(0, "more ");
  });
  press(editor, "Ctrl-y");
  expect(editor.view.state.doc.textContent).toBe(`more theirs first ${"a".repeat(12_000)}${"b".repeat(12_000)}${"c".repeat(12_000)}`);

  others(editor, (body) => {
    body.insert(0, "again ");
  });
  press(editor, "Ctrl-z");
  expect(editor.view.state.doc.textContent).toBe("again more theirs first ");
  press(editor, "Ctrl-z");
  expect(editor.view.state.doc.textContent).toBe("again more theirs ");
});

const enterLink = ({ element }: Editor, value: string): HTMLInputElement => {
  const input = [...element.ownerDocument.querySelectorAll<HTMLInputElement>("[aria-label='Address or heading']")].find((el) => el.closest("[hidden]") === null);
  if (input === undefined) throw new Error("No link input.");
  input.value = value;
  for (const event of [new Event("input"), new KeyboardEvent("keydown", { key: "Enter", bubbles: true })]) input.dispatchEvent(event);
  return input;
};

test("[DOC-1] [DOC-7] Escape blurs the editor, and mail regex rejects URLs, paths, double-at, and unescaped dots", () => {
  const editor = editing(["|see|"]);
  expect(document.activeElement).toBe(box(editor));
  expect(press(editor, "Escape")).toBe(true);
  expect(document.activeElement).not.toBe(box(editor));

  const bad = editing(["|see|"]);
  press(bad, "Ctrl-k");
  expect(enterLink(bad, "a@b@c.io").getAttribute("aria-invalid")).toBe("true");
  expect(enterLink(bad, "a@b-io").getAttribute("aria-invalid")).toBe("true");
  expect(enterLink(bad, "a@b.io/x").getAttribute("aria-invalid")).toBe("true");
  expect(enterLink(bad, "https://a@b.io").getAttribute("aria-invalid")).toBeNull();
  expect(spansOf(bad, 0)).toStrictEqual([["see", "https://a@b.io"]]);
});
