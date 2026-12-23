import type { DocNames, LiveDocument } from "@agentpages/protocol";
import { proseModel } from "@agentpages/prose";
import JSZip from "jszip";
import { expect, test } from "vitest";
import { editedIn, kept, markerOf, MAX_UPDATE_BYTES, save, worked, writtenAs, writtenFirst } from "./support/prose-live.ts";

const AT = "2026-09-29T00:00:00.000Z";

const PEOPLE_NAMES: DocNames = {
  me: "u1",
  people: [
    { id: "u1", name: "Alice" },
    { id: "u2", name: "Bob" },
  ],
  enums: [],
  tabs: [],
};

const exportDoc = async (document: LiveDocument, format: "md" | "docx"): Promise<{ blob: Uint8Array; losses: string[] }> => {
  const files = proseModel.files;
  if (files === undefined) throw new Error("missing files");
  return worked(await files.export(document, { format, names: PEOPLE_NAMES, at: AT }));
};

const zipPart = async (blob: Uint8Array, part: string): Promise<string> => {
  const zip = await JSZip.loadAsync(blob);
  return (await zip.file(part)?.async("string")) ?? "";
};

const exportXml = async (document: LiveDocument): Promise<string> => zipPart((await exportDoc(document, "docx")).blob, "word/document.xml");

const textOf = (blob: Uint8Array): string => new TextDecoder().decode(blob);

const matchesOf = (text: string | undefined, pattern: RegExp): string[] => (text ?? "").match(pattern) ?? [];

const outlineOf = (document: LiveDocument): string => {
  const outline = worked(proseModel.read(document, { view: { kind: "outline" }, names: PEOPLE_NAMES }));
  return typeof outline === "object" && outline !== null && "text" in outline ? String(outline.text) : "";
};

const idMatching = (document: LiveDocument, snippet: string): string => {
  const line = outlineOf(document).split("\n").find((one) => one.includes(snippet)) ?? "";
  return /^@(\w+)/u.exec(line)?.[1] ?? "";
};

const writtenWithNames = (markdown: string): LiveDocument => {
  const doc = kept();
  const op = { op: "insert", at: { root: true }, side: "end", content: { markdown } };
  save(doc, worked(proseModel.edit(doc, { edit: { ops: [op], names: PEOPLE_NAMES }, by: { id: "agent" }, maxUpdateBytes: MAX_UPDATE_BYTES })).change);
  return doc;
};

const tableDoc = (header: boolean, opsFor: (id: string) => unknown[]): LiveDocument => {
  const doc = writtenAs("| A | B | C |\n| - | - | - |\n| 1 | 2 | 3 |");
  const id = idMatching(doc, "|");
  const extra = header ? [] : [{ op: "set", target: { blocks: [id] }, header: false }];
  const all = [...extra, ...opsFor(id)];
  if (all.length > 0) editedIn(doc, ...all);
  return doc;
};

test("[DOC-87] markdown export keeps toggles without reporting toggle loss", async () => {
  const doc = writtenAs("<details><summary>Open</summary>\n\nInside\n\n</details>");
  const exported = await exportDoc(doc, "md");
  expect(exported.losses).toStrictEqual([]);
  expect(textOf(exported.blob)).toContain("<details>");
});

test("[DOC-87] [DOC-88] export reports losses for pending blocks, cell spans, shading, widths, toggles and alignment", async () => {
  const pendingDoc: LiveDocument = {
    session: "s",
    parts: [
      writtenFirst(1, (text) => {
        text.insert(0, "Hi");
        text.insertEmbed(2, markerOf({ type: "textblock", id: "b1" }));
        text.insertEmbed(3, markerOf({ type: "pending", id: "p1", intent: "draft" }));
      }),
    ],
  };
  expect((await exportDoc(pendingDoc, "md")).losses).toStrictEqual(["Blocks still being written were dropped."]);

  const colSpanDoc = tableDoc(true, (id) => [{ op: "set", target: { blocks: [id], row: 1, col: 1 }, colspan: 2 }]);
  expect((await exportDoc(colSpanDoc, "md")).losses).toContain("Merged cells were split.");

  const rowSpanDoc = tableDoc(true, (id) => [{ op: "set", target: { blocks: [id], row: 1, col: 1 }, rowspan: 2 }]);
  expect((await exportDoc(rowSpanDoc, "md")).losses).toContain("Merged cells were split.");

  const styledTable = tableDoc(true, (id) => [
    { op: "set", target: { blocks: [id], row: 1, col: 1 }, color: "red" },
    { op: "set", target: { blocks: [id], col: 2 }, width: 120 },
  ]);
  expect((await exportDoc(styledTable, "md")).losses).toStrictEqual(["Cell colours were dropped.", "Column widths were dropped."]);

  const toggleDoc = writtenAs("<details><summary>Sum</summary>\n\nBody\n\n</details>");
  expect((await exportDoc(toggleDoc, "docx")).losses).toStrictEqual(["Toggles are open, with what they hide shown below them."]);

  const alignedDoc = writtenAs("Centered");
  editedIn(alignedDoc, { op: "set", target: { blocks: [idMatching(alignedDoc, "Centered")] }, align: "center" });
  expect((await exportDoc(alignedDoc, "md")).losses).toStrictEqual(["Alignment was dropped."]);
});

test("[DOC-87] [DOC-88] plainBlocks resolves matching mention person and strips contents, pending and end blocks", async () => {
  const mentionDoc = writtenWithNames("Hello :mention[Bob]{id=u2}");
  expect(textOf((await exportDoc(mentionDoc, "md")).blob)).toBe("Hello @Bob");

  const mixedDoc: LiveDocument = {
    session: "s",
    parts: [
      writtenFirst(1, (text) => {
        text.insert(0, "Only");
        text.insertEmbed(4, markerOf({ type: "textblock", id: "b1" }));
        text.insertEmbed(5, markerOf({ type: "contents", id: "c1" }));
        text.insertEmbed(6, markerOf({ type: "pending", id: "p1", intent: "x" }));
        text.insertEmbed(7, markerOf({ type: "end" }));
      }),
    ],
  };
  expect((await exportXml(mixedDoc)).match(/<w:p[\s>]/gu)).toHaveLength(1);
  expect(textOf((await exportDoc(mixedDoc, "md")).blob)).toBe("Only");
});

test("[DOC-88] word runs export italic, strike, http/https links, ignore fragment links and settle link ids", async () => {
  const doc = writtenAs("*ital* ~~gone~~ [one](http://one.example) [two](https://two.example) [frag](#https://skip.example)");
  const { blob } = await exportDoc(doc, "docx");
  const xml = await zipPart(blob, "word/document.xml");
  const rels = await zipPart(blob, "word/_rels/document.xml.rels");

  expect(xml).toContain("<w:i/>");
  expect(xml).toContain("<w:strike/>");
  expect(xml).toContain('r:id="link1"');
  expect(xml).toContain('r:id="link2"');
  expect(xml.match(/<w:hyperlink /gu)).toHaveLength(2);
  expect(rels).toContain('Id="link1"');
  expect(rels).toContain("http://one.example");
  expect(rels).toContain('Id="link2"');
  expect(rels).toContain("https://two.example");
});

test("[DOC-88] word table export writes shading, DXA width, spans, header flag and empty cell paragraph", async () => {
  const headerTable = tableDoc(true, (id) => [
    { op: "set", target: { blocks: [id], row: 1, col: 1 }, colspan: 2 },
    { op: "set", target: { blocks: [id], row: 1, col: 1 }, color: "red" },
    { op: "set", target: { blocks: [id], col: 1 }, width: 100 },
  ]);
  const rows = matchesOf(await exportXml(headerTable), /<w:tr\b.*?<\/w:tr>/gsu);
  expect(rows).toHaveLength(2);
  expect(rows[0]).toContain("<w:tblHeader/>");
  expect(rows[1]).not.toContain("<w:tblHeader/>");
  expect(matchesOf(rows[0], /<w:tc\b/gu)).toHaveLength(2);
  expect(matchesOf(rows[1], /<w:tc\b/gu)).toHaveLength(3);
  expect(rows[0]).toContain('w:fill="FCE8E6"');
  expect(rows[0]).toContain('w:w="1500"');
  expect(rows[0]).toContain('w:type="dxa"');
  expect(rows[0]).toContain('w:val="2"');
  const row1Cells = matchesOf(rows[1], /<w:tc\b.*?<\/w:tc>/gsu);
  expect(row1Cells[1]).not.toContain("<w:shd");
  expect(row1Cells[1]).not.toContain("<w:tcW");

  const plainTable = tableDoc(false, () => []);
  const plainRows = matchesOf(await exportXml(plainTable), /<w:tr\b.*?<\/w:tr>/gsu);
  expect(plainRows[0]).not.toContain("<w:tblHeader/>");
  expect(plainRows[1]).not.toContain("<w:tblHeader/>");

  const emptyCellDoc: LiveDocument = {
    session: "s",
    parts: [
      writtenFirst(1, (text) => {
        text.insertEmbed(0, markerOf({ type: "table", id: "t1", header: false }));
        text.insertEmbed(1, markerOf({ type: "row", id: "r1" }));
        text.insertEmbed(2, markerOf({ type: "cell", column: "c1" }));
        text.insertEmbed(3, markerOf({ type: "end" }));
      }),
    ],
  };
  expect(await exportXml(emptyCellDoc)).toMatch(/<w:tc>.*<w:p\/>.*<\/w:tc>/su);
});

test("[DOC-88] word paragraphs export bullet, ordered, check, quote, toggle, alignment and divider styles", async () => {
  const doc = writtenAs("- Bullet\n\n1. First\n\n- [x] Done\n\n> Quoted\n\n<details><summary>Sum</summary>\n\nBody\n\n</details>\n\n---\n\nAligned\n\nPlain");
  editedIn(doc, { op: "set", target: { blocks: [idMatching(doc, "Aligned")] }, align: "center" });

  const { blob } = await exportDoc(doc, "docx");
  const paragraphs = matchesOf(await zipPart(blob, "word/document.xml"), /<w:p\b.*?<\/w:p>/gsu);
  const styles = await zipPart(blob, "word/styles.xml");
  const numbering = await zipPart(blob, "word/numbering.xml");

  expect(paragraphs[0]).toContain('<w:ilvl w:val="0"/>');
  expect(paragraphs[1]).toContain("<w:numPr>");
  expect(paragraphs[2]).toContain('w:left="360"');
  expect(paragraphs[3]).toContain('w:left="360"');
  expect(paragraphs[3]).toContain('w:color="BBBBBB"');
  expect(paragraphs[3]).toContain('w:sz="12"');
  expect(paragraphs[4]).toContain("<w:b/>");
  expect(paragraphs[4]).toContain('w:left="0"');
  expect(paragraphs[6]).toContain('<w:bottom w:val="single" w:color="BBBBBB" w:sz="6" w:space="1"/>');
  expect(paragraphs[7]).toContain('<w:jc w:val="center"/>');
  expect(paragraphs[8]).not.toContain("<w:jc");
  expect(styles).toContain("Courier New");
  expect(numbering).toContain('w:left="360"');
  expect(numbering).toContain('w:left="720"');
});

test("[DOC-88] word footnotes collect nested blocks and exclude them from main document body", async () => {
  const doc = writtenAs("- Outer\n\n  Nested before[^n1]\n\n[^n1]: Note one\n\n    Note two\n\nAfter");
  const { blob } = await exportDoc(doc, "docx");
  const body = await zipPart(blob, "word/document.xml");
  const notes = await zipPart(blob, "word/footnotes.xml");

  expect(notes).toContain("Note one");
  expect(notes).toContain("Note two");
  expect(notes).not.toContain("Nested before");
  expect(notes).not.toContain("After");
  expect(body).toContain("Nested before");
  expect(body).toContain("After");
  expect(body).not.toContain("Note one");
  expect(body).not.toContain("Note two");
});
