import { insertBlocks, parseMarkdown, stepsWritten, TEXT, tooLargeOf } from "@agentpages/prose";
import { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { atEnd, fence } from "./support/markdown.ts";
import { docFrom, done, idsIn, refused, written } from "./support/prose.ts";

const yjsTextOf = (markdown: string): { doc: ReturnType<typeof docFrom>; yjs: Y.Doc; text: Y.Text } => {
  const yjs = new Y.Doc();
  const [doc, text] = [docFrom(markdown), yjs.getText(TEXT)];
  insertBlocks(text, [0, doc.children]);
  return { doc, yjs, text };
};

test("[DOC-45] [PROSE-50] markdown parser rejects file picture urls whose file id fails the id pattern", () => {
  expect(parseMarkdown("![A dot](file:bad!)").blocks[0]?.type.name).toBe("textblock");
  expect(parseMarkdown("![A dot](file:a/b)").blocks[0]?.type.name).toBe("textblock");
});

test("[DOC-51] [PROSE-51] visual validation checks display-mode latex, trimmed picture alt, exact refusal messages, and chart-only files", () => {
  const doc = written("text");
  const displayLatex = done(doc, atEnd(fence("latex", String.raw`\begin{align} a &= b \end{align}`)));
  expect(displayLatex.files).toStrictEqual([]);

  const jsonChart = done(doc, atEnd(fence("json", '{"mark": "line", "x": "Month", "y": ["Sales"], "file": "sales-csv"}')));
  expect(jsonChart.files).toStrictEqual([]);

  const picDoc = written("![A dot](file:dot-png)");
  const [picId = ""] = idsIn(picDoc);
  const blankAlt = refused(picDoc, { op: "set", target: { blocks: [picId] }, alt: "   " });
  expect(blankAlt.code).toBe("visual_invalid");
  expect(blankAlt.message).toMatch(/^The picture of block \w+ would not be drawn, so nothing was saved\.\n/u);

  const badCsv = refused(doc, atEnd(fence("csv", "a,b\n1\n2")));
  expect(badCsv.code).toBe("visual_invalid");
  expect(badCsv.message).toMatch(/^The `csv` of block \w+ would not be drawn, so nothing was saved\.\n/u);
  expect(badCsv.message.split("\n")).toHaveLength(3);
});

test("[PROSE-11] [PROSE-50] tooLargeOf allows an uncut marker whose byte size equals the update limit", () => {
  const { doc, text } = yjsTextOf('![A](file:dot-png "One")');
  const change = done(doc, { op: "set", target: { blocks: idsIn(doc) }, caption: "Two" }).transform;

  expect(tooLargeOf(text, [[change], 193])).toBeUndefined();
  expect(tooLargeOf(text, [[change], 192])).toBe("block");
});

test("[PROSE-11] cutToFit splits deleted block text at exact byte boundaries and leaves whole table row deletes uncut", () => {
  const { doc, yjs, text } = yjsTextOf("abc");
  const lengths: number[] = [];
  yjs.on("afterTransaction", () => {
    lengths.push(text.length);
  });
  stepsWritten(text, [[new Transform(doc).delete(1, 4)], { most: 242 }]);
  expect(lengths).toStrictEqual([2, 1]);

  const table = yjsTextOf("| A | B |\n| - | - |\n| 1 | 2 |\n| 3 | 4 |");
  stepsWritten(table.text, [[new Transform(table.doc).delete(0, table.doc.content.size)], { most: 500 }]);
  expect(table.text.length).toBe(0);
});
