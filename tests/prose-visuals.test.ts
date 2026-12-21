import { expect, test } from "vitest";
import { chartOf, drawingOf, edit, labelsOf, printMarkdown, proposed, proseModel, runsIn } from "@agentpages/prose";
import { Transform } from "prosemirror-transform";
import type { DocOp } from "@agentpages/protocol";
import { atEnd as writing, fence } from "./support/markdown.ts";
import { asking, doneBy, editedIn, editing, idsOf, kept, markerOf, mergedInto, merging, personAt, readText, type Kept, writtenAs } from "./support/prose-live.ts";
import { AGENT, counting, done, idsIn, markdownOf, NAMES, refused, textOf, written } from "./support/prose.ts";
import * as Y from "yjs";

const errorsOf = (svg: string): string[] => {
  const read = drawingOf(svg);
  return "errors" in read ? read.errors : [];
};

const labelsIn = (svg: string): string[][] => {
  const read = drawingOf(svg);
  return "ok" in read ? labelsOf(read.ok).map(({ id, text }) => [id, text]) : [];
};

const CHART = fence("chart", '{"mark": "bar", "x": "Quarter", "y": ["Revenue", "Cost"]}\n\nQuarter,Revenue,Cost\nQ1,10,8\nQ2,12,9');

const DRAWING = fence("svg", '<svg viewBox="0 0 100 40"><rect width="100" height="40" fill="none" stroke="currentColor"/><text id="title" x="10" y="25">Start</text></svg>');

test("[DOC-40] [DOC-41] [DOC-42] [DOC-43] [DOC-44] an agent writes code, a formula, a diagram, a grid and a Markdown exhibit, and reads them back as it wrote them", () => {
  const markdown = [
    fence("ts", "const a = 1;"),
    fence("latex", String.raw`\int_0^1 x^2 \, dx = \frac{1}{3}`),
    fence("mermaid", "flowchart LR\n  A --> B"),
    fence("csv", "name,count\napples,3"),
    fence("markdown", "# Title\n\n- an item"),
  ].join("\n\n");

  expect(printMarkdown(written(markdown).children)).toBe(markdown);
});

test("[DOC-51] [PROSE-51] an agent's broken visual is refused with exact errors, and nothing is saved", () => {
  const doc = written("text");

  expect(refused(doc, writing(fence("latex", String.raw`\frac{1}{2`)))).toMatchObject({ code: "visual_invalid", message: expect.stringContaining("1 { is never closed.") as unknown });
  expect(refused(doc, writing(fence("latex", String.raw`x = \notacommand`)))).toMatchObject({ message: expect.stringContaining(String.raw`Undefined control sequence: \notacommand`) as unknown });
  expect(refused(doc, writing(fence("csv", "a,b\n1")))).toMatchObject({ message: expect.stringContaining("Line 2 has 1 values, the first 2.") as unknown });
  expect(refused(doc, writing(fence("mermaid", "A --> B")))).toMatchObject({ message: expect.stringContaining("names no kind of diagram") as unknown });
  expect(refused(doc, writing(fence("chart", '{"mark": "pie", "x": "a", "y": ["b"]}\n\na,b\nx,1')))).toMatchObject({ message: expect.stringContaining('`mark` is "pie": it is one of bar, line, area, point.') as unknown });
  expect(refused(doc, writing(fence("chart", '{"mark": "bar", "x": "a", "y": ["b"]}\n\na,b\nx,ten')))).toMatchObject({ message: expect.stringContaining('Row 1, `b`: "ten" is no number.') as unknown });
  expect(refused(doc, writing(fence("svg", '<svg>\n  <script>alert(1)</script>\n</svg>')))).toMatchObject({ message: expect.stringContaining("At line 2, column 3: <script> is no element a drawing may have.") as unknown });
});

/** A formula whose closing brace Ben suggests taking away. */
const braceStruck = (): Transform["doc"] => {
  const doc = written(fence("latex", String.raw`\frac{1}{2} + 3`));
  const brace = doc.textContent.lastIndexOf("}") + 1;
  return proposed(new Transform(doc).delete(brace, brace + 1), { by: { s: "bbbbb", id: "v-ben", name: "Ben" }, random: counting() }).edit.doc;
};

const outcomeOf = (suggest: boolean): string => {
  const result = edit(braceStruck(), { ops: [{ op: "insert", at: { find: "3" }, side: "after", content: { text: "4" } }], suggest, by: AGENT, random: counting(), names: NAMES });
  return "refusal" in result ? result.refusal.code : "done";
};

test("[PROSE-51] [PROSE-38] an agent's suggestion is drawn as the visual would be once every suggestion is accepted, and its edit as it is", () => {
  expect([outcomeOf(true), outcomeOf(false)]).toStrictEqual(["visual_invalid", "done"]);
});

const withCaption = (caption: string): Kept => writtenAs(`![A dot](file:dot-png "${caption}")`);

/** What an agent is told that gives the picture of a document a caption, in a Store that takes so many bytes at once. */
const askedFor = (document: Kept, [caption, maxUpdateBytes]: [string, number]): unknown => {
  const verdict = proseModel.edit(document, { ...editing([{ op: "set", target: { blocks: idsOf(document) }, caption }]), maxUpdateBytes });
  return verdict.ok ? "done" : verdict.refusal.code;
};

test("[PROSE-50] [PROSE-11] an agent's caption that is too large for one update is refused, and one that was so can be shortened", () => {
  expect([askedFor(withCaption("One"), ["w".repeat(5000), 4000]), askedFor(withCaption("One"), ["w".repeat(500), 4000])]).toStrictEqual(["block_too_large", "done"]);
  expect([askedFor(withCaption("w".repeat(6000)), ["w".repeat(5000), 4000]), askedFor(withCaption("w".repeat(6000)), ["w".repeat(7000), 4000])]).toStrictEqual(["done", "block_too_large"]);
});

/** The same, as a suggestion of the agent. */
const suggestedFor = (document: Kept, [caption, maxUpdateBytes]: [string, number]): unknown => {
  const verdict = asking(document, { ops: [{ op: "set", target: { blocks: idsOf(document) }, caption }], suggest: true }, maxUpdateBytes);
  return verdict.ok ? "done" : verdict.refusal.code;
};

test("[PROSE-50] [PROSE-38] a suggested caption too large for one update is refused, and one that fits is made", () => {
  expect([suggestedFor(withCaption("One"), ["w".repeat(5000), 4000]), suggestedFor(withCaption("One"), ["w".repeat(500), 4000])]).toStrictEqual(["block_too_large", "done"]);
});

test("[DOC-49] [PROSE-53] a drawing has only what the allow-list has: no script, no foreignObject, no outside references", () => {
  expect(errorsOf('<svg><foreignObject><div>hi</div></foreignObject></svg>')[0]).toContain("<foreignObject> is no element");
  expect(errorsOf('<svg><rect onclick="x()"/></svg>')[0]).toContain("onclick= is not allowed");
  expect(errorsOf('<svg><use href="https://example.com/a.svg#x"/></svg>')[0]).toContain("leads outside the drawing");
  expect(errorsOf('<svg><rect fill="url(https://example.com/x)"/></svg>')[0]).toContain("leads outside the drawing");
  expect(errorsOf('<svg><rect style="fill:red"/></svg>')[0]).toContain("style= is not allowed");
  expect(errorsOf("<!DOCTYPE svg><svg/>")[0]).toContain("Only elements are allowed here");
  expect(errorsOf('<svg><defs><linearGradient id="g"/></defs><rect fill="url(#g)"/><use href="#g"/></svg>')).toStrictEqual([]);
});

test("[DOC-47] [DOC-48] [PROSE-52] an agent writes a chart of rows and changes one number, and the chart follows", () => {
  const doc = written(CHART);
  const changed = done(doc, { op: "replace", target: { find: "12", within: String(idsIn(doc)[0]) }, content: { text: "14" } }).doc;
  const chart = chartOf(changed.child(0).textContent);

  expect(chart).toMatchObject({ ok: { spec: { mark: "bar", x: "Quarter", y: ["Revenue", "Cost"] }, header: ["Quarter", "Revenue", "Cost"], rows: [["Q1", 10, 8], ["Q2", 14, 9]] } });
});

test("[DOC-47] a chart may take its rows from a CSV file of the page", () => {
  expect(chartOf('{"mark": "line", "x": "Month", "y": ["Sales"], "file": "sales-csv"}')).toMatchObject({ ok: { spec: { file: "sales-csv" }, rows: [] } });
});

test("[DOC-49] [DOC-50] an agent draws with vector shapes and changes one label by name", () => {
  const doc = written(DRAWING);
  const relabelled = done(doc, { op: "replace", target: { find: "Start", within: String(idsIn(doc)[0]) }, content: { text: "Begin &amp; go" } }).doc;

  expect(labelsIn(relabelled.child(0).textContent)).toStrictEqual([["title", "Begin & go"]]);
});

test("[DOC-45] [DOC-53] [PROSE-50] an agent places a picture with alt text and a caption, then sizes and aligns it", () => {
  const doc = written('![A bar chart of sales](file:sales-png "Sales by month")');
  const [id = ""] = idsIn(doc);
  const sized = done(doc, { op: "set", target: { blocks: [id] }, width: 480, align: "center", caption: "Sales, 2026" }).doc;

  expect(markdownOf(doc)).toBe('![A bar chart of sales](file:sales-png "Sales by month")');
  expect(textOf(sized, { kind: "block", id })).toMatch(/^@\w+ [0-9a-f]{8} align=center width=480\n!\[A bar chart of sales\]\(file:sales-png "Sales, 2026"\)$/u);
  expect(refused(doc, writing("![](file:other-png)"))).toMatchObject({ code: "visual_invalid", message: expect.stringContaining("A picture needs words") as unknown });
  expect(refused(doc, { op: "set", target: { blocks: [id] }, level: 2 })).toMatchObject({ code: "wrong_target" });
});

test("[DOC-54] [PROSE-55] a page shown in a document is written and read by its link", () => {
  const doc = written('::page{url="https://pages.test/p/00000000-0000-4000-8000-000000000002/secret"}');

  expect(markdownOf(doc)).toBe('::page{url="https://pages.test/p/00000000-0000-4000-8000-000000000002/secret"}');
  expect(textOf(doc, { kind: "outline" })).toContain("::page{url=https://pages.test/p/");
  expect(written('::page{url="javascript:alert(1)"}').child(0).type.name).toBe("textblock");
});

const isMergedWith = (attributes: Record<string, unknown>): boolean => {
  const document = kept();
  return merging(document, doneBy(document, (text) => { text.insertEmbed(0, markerOf(attributes)); })).ok;
};

test("[PROSE-50] [PROSE-55] [LIVE-3] an editor's picture or page with an attribute that the schema refuses is not saved", () => {
  const [picture, embed] = [{ type: "picture", id: "p1", file: "dot-png" }, { type: "embed", id: "e1", url: "https://pages.test/p/a#b" }];

  expect([picture, { ...picture, alt: "A dot", width: 300, align: "center" }, embed].map(isMergedWith)).toStrictEqual([true, true, true]);
  expect([{ ...picture, file: "https://a.test/x.png" }, { ...picture, width: 1 }, { ...picture, align: "top" }, { ...picture, onload: "x()" }, { type: "picture", id: "p1" }].map(isMergedWith)).toStrictEqual([false, false, false, false, false]);
  expect([{ ...embed, url: "javascript:x()" }, { ...embed, url: 7 }, { type: "embed", id: "e1" }].map(isMergedWith)).toStrictEqual([false, false, false]);
});

/** Sets an attribute of the first block, as an editor does. */
const setting = (name: string, value: unknown) => (text: Y.Text): void => {
  const marker: unknown = runsIn(text)[0]?.marker;
  if (marker instanceof Y.Map) marker.set(name, value);
};

const withoutIds = (document: Kept): string => readText(document).replaceAll(/^@\w+ [0-9a-f]{8}/gmu, "@");

test("[PROSE-50] [PROSE-12] one person widens a picture while another captions it, and a later move of an agent keeps both", () => {
  const document = writtenAs("![A dot](file:dot-png)\n\nwords");
  const [wider, captioned] = [doneBy(document, setting("width", 300)), doneBy(document, setting("caption", "One dot"))];
  mergedInto(document, wider);
  mergedInto(document, captioned);
  editedIn(document, { op: "move", target: { blocks: [String(idsOf(document)[0])] }, at: { root: true }, side: "end" });

  expect(withoutIds(document)).toContain('words\n@ width=300\n![A dot](file:dot-png "One dot")');
  expect(withoutIds(document).match(/file:dot-png/gu)).toHaveLength(1);
});

test("[PROSE-50] [PROSE-55] a person takes back the removal of a picture and a page, and each is there once, as it was", () => {
  const document = writtenAs('![A dot](file:dot-png "One dot")\n\n::page{url="https://pages.test/p/a#b"}\n\nwords');
  const before = withoutIds(document);
  const { text, history, save } = personAt(document);
  text.delete(0, 2);
  save();
  const removed = withoutIds(document);
  history.undo();
  save();

  expect(removed).not.toContain("file:");
  expect(withoutIds(document)).toBe(before);
});

const visualEdit = (doc: Parameters<typeof done>[0], [op, suggest]: [DocOp, boolean]): unknown => {
  const result = edit(doc, { ops: [op], random: counting(), names: NAMES, by: AGENT, suggest });
  return "refusal" in result ? result.refusal : markdownOf(result.transform.doc);
};

const suggestedIn = (doc: Parameters<typeof done>[0], op: DocOp): Parameters<typeof done>[0] => {
  const result = edit(doc, { ops: [op], random: counting(), names: NAMES, by: AGENT, suggest: true });
  if ("refusal" in result) throw new Error(result.refusal.message);
  return result.transform.doc;
};

test("[PROSE-36] [PROSE-51] a visual is checked as a suggestion would make it, and as it stands while a suggestion of it is open", () => {
  const line: DocOp = { op: "replace", target: { find: '"bar"' }, content: { text: '"line"' } };
  const suggested = suggestedIn(written(CHART), line);
  const rows: DocOp = { op: "replace", target: { find: "Q2,12,9" }, content: { text: "Q2,12,10" } };

  expect([false, true].map((suggest) => visualEdit(suggested, [rows, suggest]))).toStrictEqual([expect.stringContaining("Q2,12,10"), expect.stringContaining("Q2,12,")]);
  expect(visualEdit(written(CHART), [{ op: "replace", target: { find: '"bar"' }, content: { text: '"pie"' } }, true])).toMatchObject({ code: "visual_invalid" });
});
