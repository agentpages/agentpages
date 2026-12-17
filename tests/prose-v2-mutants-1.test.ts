import { csvOf, PAGE_LINK, parseMarkdown, printMarkdown, proseModel, schema } from "@agentpages/prose";
import { expect, test } from "vitest";
import { atEnd, fence } from "./support/markdown.ts";
import { editing, idsOf, writtenAs } from "./support/prose-live.ts";
import { done, idsIn, refused, textOf, written } from "./support/prose.ts";

test("[PROSE-50] [PROSE-55] picture and embed schema reject non-string values, loose links, and non-empty defaults", () => {
  expect(() => schema.nodes.picture.create({ file: { toString: () => "dot-png" } })).toThrow(RangeError);
  expect(() => schema.nodes.embed.create({ url: { toString: () => "https://pages.test/p/1" } })).toThrow(RangeError);
  expect(PAGE_LINK.test("lead https://pages.test/p/1")).toBe(false);
  expect(PAGE_LINK.test("https://pages.test/p/1 tail")).toBe(false);
  expect(schema.nodes.picture.create({ file: "dot-png" }).attrs).toMatchObject({ alt: "", caption: "" });
});

test("[DOC-45] [PROSE-50] picture outline shows alt and file without a null width attribute", () => {
  const doc = written("![A dot](file:dot-png)");

  expect(textOf(doc, { kind: "outline" })).toMatch(/^@root [0-9a-f]{8}\n@\w+ [0-9a-f]{8} !\[A dot\]\(file:dot-png\)$/u);
});

test("[DOC-43] [DOC-51] csv reader trims fields, unescapes quotes, normalizes line endings, and reports exact error lines", () => {
  expect(csvOf('"a""b", c ')).toStrictEqual({ rows: [['a"b', "c"]] });
  expect(csvOf("a,b\r\n1,2\r\n\r\n")).toStrictEqual({ rows: [["a", "b"], ["1", "2"]] });
  expect(csvOf("")).toStrictEqual({ rows: [[""]] });
  expect(csvOf('"",a,,b')).toStrictEqual({ rows: [["", "a", "", "b"]] });
  expect(csvOf('"unclosed')).toStrictEqual({ error: "Line 1: a quote is not closed, or text follows one." });
  expect(csvOf('"a"x')).toStrictEqual({ error: "Line 1: a quote is not closed, or text follows one." });
  expect(csvOf('a,b\n"unclosed')).toStrictEqual({ error: "Line 2: a quote is not closed, or text follows one." });
  expect(csvOf('"a\nb",c\n"unclosed')).toStrictEqual({ error: "Line 3: a quote is not closed, or text follows one." });
});

test("[PROSE-50] [PROSE-51] visual_invalid and block_too_large refusals carry InvalidParams error name", () => {
  const doc = written("text");
  expect(refused(doc, atEnd(fence("csv", "a,b\n1")))).toMatchObject({ error: "InvalidParams", code: "visual_invalid" });

  const keptDoc = writtenAs('![A dot](file:dot-png "One")');
  const verdict = proseModel.edit(keptDoc, { ...editing([{ op: "set", target: { blocks: idsOf(keptDoc) }, caption: "w".repeat(5000) }]), maxUpdateBytes: 4000 });
  expect(verdict).toMatchObject({ ok: false, refusal: { error: "InvalidParams", code: "block_too_large" } });
});

const firstType = (markdown: string): string | undefined => parseMarkdown(markdown).blocks[0]?.type.name;

test("[DOC-45] [DOC-54] [PROSE-50] [PROSE-55] markdown parser and printer handle picture and embed edge cases", () => {
  const plain = parseMarkdown("![A dot](file:dot-png)").blocks;
  const titled = parseMarkdown('![A dot](file:dot-png "Cap")').blocks;

  expect(plain[0]?.attrs).toMatchObject({ file: "dot-png", alt: "A dot", caption: "" });
  expect(printMarkdown(plain)).toBe("![A dot](file:dot-png)");
  expect(printMarkdown(titled)).toBe('![A dot](file:dot-png "Cap")');
  expect(firstType("![A dot](file:dot-png) extra")).toBe("textblock");
  expect(firstType("# ![A dot](file:dot-png)")).toBe("textblock");
  expect(firstType("![A dot](xxxxxfoo)")).toBe("textblock");
  expect(firstType("![A dot](file:bad id!)")).toBe("textblock");
  expect(firstType('::page{url="https://pages.test/p/1"}')).toBe("embed");
  expect(firstType('::page{url="not-a-url"}')).toBe("textblock");
  expect(firstType("::page")).toBe("textblock");
  expect(firstType("::unknown")).toBe("textblock");
  expect(firstType("::toString")).toBe("textblock");
});

test("[PROSE-50] picture ops route set on pictures and leave other ops and blocks to plain edits", () => {
  const doc = written("![A dot](file:dot-png)");
  const extended = done(doc, { op: "insert", at: { root: true }, side: "end", content: { text: "after" } }).doc;
  const [, textId = ""] = idsIn(extended);
  const aligned = done(extended, { op: "set", target: { blocks: [textId] }, align: "center" }).doc;

  expect(aligned.child(1).attrs.align).toBe("center");
});
