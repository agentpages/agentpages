import { fromBase64, toBase64 } from "@agentpages/protocol";
import JSZip from "jszip";
import { expect, test } from "vitest";
import { type DocWorld, docWorld } from "./support/doc-world.ts";
import { op } from "./support/store.ts";

const WRITTEN = "# Plan\n\nShip <u>soon</u> on :date[2026-09-29], with **care**.[^n1]\n\n- [x] Draft\n\n| Task | Due |\n|-|-|\n| Ship | Friday |\n\n[^n1]: Or sooner.\n\n::toc";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const written = async ({ agent }: DocWorld): Promise<void> => {
  await agent("doc_edit", { opId: op(1), ops: [{ op: "insert", at: { root: true }, side: "end", content: { markdown: WRITTEN } }] });
};

const bytesOf = async ({ agent }: DocWorld, id: string): Promise<Uint8Array> => {
  const got = await agent("files_get", { id });
  return fromBase64(typeof got === "object" && got !== null && "blob" in got ? String(got.blob) : "");
};

/** Paragraphs of Word that no export of ours writes: code in a monospace font, words in red and in black, a rule, a box to tick, a page break with a line under it. */
const WRITTEN_IN_WORD = [
  '<w:p><w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/></w:rPr><w:t>let x = 1;</w:t></w:r></w:p>',
  '<w:p><w:r><w:rPr><w:color w:val="FF0000"/></w:rPr><w:t>Urgent</w:t></w:r><w:r><w:rPr><w:color w:val="000000"/></w:rPr><w:t xml:space="preserve"> now</w:t></w:r></w:p>',
  '<w:p><w:r><w:pict><v:rect o:hr="t" style="width:0;height:1.5pt"/></w:pict></w:r></w:p>',
  '<w:p><w:sdt><w:sdtPr><w14:checkbox><w14:checked w14:val="1"/></w14:checkbox></w:sdtPr><w:sdtContent><w:r><w:t>☒</w:t></w:r></w:sdtContent></w:sdt><w:r><w:t xml:space="preserve"> Signed</w:t></w:r></w:p>',
  '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6"/></w:pBdr></w:pPr><w:r><w:br w:type="page"/></w:r></w:p>',
].join("");

const writtenInWord = async (blob: Uint8Array): Promise<string> => {
  const zip = await JSZip.loadAsync(blob);
  const xml = (await zip.file("word/document.xml")?.async("string")) ?? "";
  zip.file("word/document.xml", xml.replace("<w:sectPr", `${WRITTEN_IN_WORD}<w:sectPr`));
  return toBase64(new Uint8Array(await zip.generateAsync({ type: "uint8array" })));
};

const asObject = (answer: unknown): object => (typeof answer === "object" && answer !== null ? answer : {});

const markdownOf = async ({ agent }: DocWorld, tab: string): Promise<string> => {
  const read = await agent("doc_read", { tab, view: { kind: "document" } });
  const text = typeof read === "object" && read !== null && "text" in read ? String(read.text) : "";
  return text.split("\n").filter((line) => !line.startsWith("@")).join("\n");
};

test("[DOC-87] [FILES-12] [FILES-15] [FILES-16] [RENDER-25] a tab exported to Markdown is a page file, with chips as their labels and a list of what did not carry", async () => {
  const doc = await docWorld();
  await written(doc);
  const exported = await doc.agent("pages_export", { opId: op(2), fileId: "plan-md", name: "Plan.md", format: "md" });

  expect(exported).toMatchObject({
    file: { id: "plan-md", name: "Plan.md", mimeType: "text/markdown" },
    losses: ["Underlines were dropped.", "Chips became their labels.", "The table of contents was dropped."],
  });
  expect(new TextDecoder().decode(await bytesOf(doc, "plan-md"))).toMatch(/^# Plan\n\nShip soon on 2026-09-29, with \*\*care\*\*\.\[\^\w+\]\n\n- \[x\] Draft\n\n\| Task \| Due/u);
});

test("[DOC-88] [DOC-89] [FILES-13] [FILES-15] [FILES-17] a tab exported to Word comes back as a new tab of the same words", async () => {
  const doc = await docWorld();
  await written(doc);
  const exported = await doc.agent("pages_export", { opId: op(2), fileId: "plan-docx", name: "Plan.docx", format: "docx" });
  const imported = await doc.agent("doc_import", { opId: op(3), fileId: "plan-docx", id: "t2" });

  expect(exported).toMatchObject({ file: { mimeType: DOCX }, losses: ["Chips became their labels.", "The table of contents was dropped."] });
  expect(imported).toMatchObject({ revision: 1, notices: [] });
  await expect(doc.agent("doc_read", { view: { kind: "tabs" } })).resolves.toMatchObject({ text: "@main Tab 1\n@t2 Plan" });
  await expect(markdownOf(doc, "t2")).resolves.toMatch(/^# Plan\nShip <u>soon<\/u> on 2026-09-29, with \*\*care\*\*\.\[\^\w+\]\n- \[x\] Draft\n\| Task \| Due \|/u);
});

test("[DOC-89] highlights, code, dividers and tasks of a Word file come back as themselves, with nothing lost", async () => {
  const doc = await docWorld();
  const markdown = "Ship <mark color=green>now</mark> with `care` and <font color=red>haste</font>.\n```\nconst a = 1;\nb();\n```\n---\n- [x] Draft\n- [ ] Review";
  await doc.agent("doc_edit", { opId: op(1), ops: [{ op: "insert", at: { root: true }, side: "end", content: { markdown } }] });
  await doc.agent("pages_export", { opId: op(2), fileId: "word", name: "Kept.docx", format: "docx" });
  const imported = await doc.agent("doc_import", { opId: op(3), fileId: "word", id: "t2" });

  expect(imported).toMatchObject({ notices: [] });
  await expect(markdownOf(doc, "t2")).resolves.toBe(await markdownOf(doc, "main"));
});

test("[DOC-89] code in a monospace font, coloured words, rules and ticked boxes that Word wrote come back as code, colours, dividers and tasks", async () => {
  const doc = await docWorld();
  await doc.agent("doc_edit", { opId: op(1), ops: [{ op: "insert", at: { root: true }, side: "end", content: { markdown: "Start" } }] });
  await doc.agent("pages_export", { opId: op(2), fileId: "word", name: "Start.docx", format: "docx" });
  const blob = await writtenInWord(await bytesOf(doc, "word"));
  await doc.agent("files_put", { opId: op(3), id: "edited", name: "Edited.docx", mimeType: DOCX, blob });
  const imported = await doc.agent("doc_import", { opId: op(4), fileId: "edited", id: "t2" });

  expect(imported).toMatchObject({ notices: [] });
  await expect(markdownOf(doc, "t2")).resolves.toBe('Start\n```\nlet x = 1;\n```\n<font color="red">Urgent</font> now\n---\n- [x] Signed');
});

test("[FILES-15] [FILES-17] a format the type does not export, a tab that exists, a missing file and a file that is not Word are refused", async () => {
  const doc = await docWorld();
  await doc.agent("files_put", { opId: op(2), id: "notes", name: "notes.docx", mimeType: DOCX, blob: toBase64(new TextEncoder().encode("plain words")) });

  await expect(doc.agent("pages_export", { opId: op(3), fileId: "x", name: "x.pdf", format: "pdf" })).resolves.toMatchObject({ error: "InvalidParams", message: "format: this page is not saved as pdf. There are: md, docx." });
  await expect(doc.agent("doc_import", { opId: op(4), fileId: "notes", id: "main" })).resolves.toMatchObject({ error: "InvalidParams", message: "The file is not a Word file (.docx), which is all that a tab is made of. Write other text into the document instead." });
  await expect(doc.agent("doc_import", { opId: op(5), fileId: "gone", id: "t2" })).resolves.toMatchObject({ error: "NotFound", message: "The page has no file gone. There are: notes." });
});

test("[FILES-14] a person's view exports and imports through the same Store services as an agent", async () => {
  const doc = await docWorld();
  await written(doc);
  const fromAgent = await doc.agent("pages_export", { opId: op(2), fileId: "by-agent", name: "Plan.md", format: "md" });
  const fromView = await doc.viewer("ann", { method: "agentpages/pages/export", params: { opId: op(3), fileId: "by-view", name: "Plan.md", format: "md" } });
  await doc.agent("pages_export", { opId: op(4), fileId: "word", name: "Plan.docx", format: "docx" });
  await doc.agent("doc_import", { opId: op(5), fileId: "word", id: "t2" });
  const imported = await doc.viewer("ann", { method: "agentpages/doc/import", params: { opId: op(6), fileId: "word", id: "t3", name: "Copy" } });

  expect(fromView).toStrictEqual({ ...asObject(fromAgent), file: expect.objectContaining({ id: "by-view" }) as unknown });
  expect(await bytesOf(doc, "by-view")).toStrictEqual(await bytesOf(doc, "by-agent"));
  expect(imported).toMatchObject({ revision: 1 });
  await expect(markdownOf(doc, "t3")).resolves.toBe(await markdownOf(doc, "t2"));
});
