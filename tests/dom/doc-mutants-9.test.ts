import type { Node } from "prosemirror-model";
import { expect, test } from "vitest";
import { box, editing, selectBlock, told } from "../support/doc-editor.ts";
import { pairOn } from "../support/doc-pair.ts";

const blockTypes = (doc: Node): string[] => doc.children.map((node) => node.type.name);

test("[DOC-15] [DOC-7] toggle arrow is non-editable, non-toggle blocks omit data-open, and NodeSelection on a hidden child leaves its toggle closed", () => {
  const editor = editing(["v header|", "  body", "plain"]);
  expect(box(editor).querySelector('[data-kind="toggle"] .arrow')?.getAttribute("contenteditable")).toBe("false");
  expect(box(editor).querySelector<HTMLElement>('[data-kind="paragraph"]:not([data-hidden])')?.dataset.open).toBeUndefined();
  selectBlock(editor, 1);
  expect(box(editor).querySelector<HTMLElement>('[data-kind="toggle"]')?.dataset.open).toBe("false");
});

test("[LIVE-12] [LIVE-18] [DOC-27] size check accounts for completed ids pushing an inserted table over the limit", async () => {
  const { one: typist } = await pairOn([{ text: "start" }], { seed: 91, maxUpdateBytes: 3300 });
  const { view } = typist.opened;
  const blank = (): Node => view.state.schema.node("cell", { column: null }, [view.state.schema.node("textblock", { id: null })]);
  const table = view.state.schema.node("table", { id: null, header: true }, [view.state.schema.node("row", { id: null }, Array.from({ length: 8 }, blank))]);
  view.dispatch(view.state.tr.insert(0, table));
  expect(blockTypes(view.state.doc)).toStrictEqual(["textblock"]);
  expect(told(typist.opened)).toContain("That row is too large");
});
