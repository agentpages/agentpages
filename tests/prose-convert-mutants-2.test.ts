import { expect, test } from "vitest";
import JSZip from "jszip";
import { proseModel } from "@agentpages/prose";
import type { DocNames, LiveDocument } from "@agentpages/protocol";
import { readText, worked, writtenAs } from "./support/prose-live.ts";

const AT = "2026-09-29T00:00:00.000Z";

const NO_NAMES: DocNames = { me: "", people: [], enums: [], tabs: [] };

const PNG_1X1 = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 10, 73, 68, 65, 84, 120, 156, 99, 0, 1, 0, 0, 5, 0, 1, 13, 10, 45, 180, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
]);

const liveFiles = (): NonNullable<typeof proseModel.files> => {
  const files = proseModel.files;
  if (files === undefined) throw new Error("missing files");
  return files;
};

const baseDocx = async (markdown = "Start"): Promise<Uint8Array> =>
  worked(await liveFiles().export(writtenAs(markdown), { format: "docx", names: NO_NAMES, at: AT })).blob;

const patchDocx = async (blob: Uint8Array, patch: (zip: JSZip) => Promise<void>): Promise<Uint8Array> => {
  const zip = await JSZip.loadAsync(blob);
  await patch(zip);
  return zip.generateAsync({ type: "uint8array" });
};

const appendXml = async (zip: JSZip, xml: string): Promise<void> => {
  const current = (await zip.file("word/document.xml")?.async("string")) ?? "";
  zip.file("word/document.xml", current.replace("<w:sectPr", `${xml}<w:sectPr`));
};

const importDocx = async (blob: Uint8Array): Promise<{ markdown: string; losses: string[] }> => {
  const { update, losses } = worked(await liveFiles().import({ format: "docx", blob }));
  const doc: LiveDocument = { session: "s", parts: [update] };
  const markdown = readText(doc).split("\n").filter((line) => !line.startsWith("@")).join("\n");
  return { markdown, losses };
};

test("[DOC-89] colored import distinguishes non-red colors and replaces existing run style", async () => {
  const blob = await patchDocx(await baseDocx(), async (zip) => {
    const runs = [
      '<w:p><w:r><w:rPr><w:color w:val="1967D2"/></w:rPr><w:t>Blue</w:t></w:r></w:p>',
      '<w:p><w:r><w:rPr><w:rStyle w:val="Emphasis"/><w:color w:val="FF0000"/></w:rPr><w:t>Styled</w:t></w:r></w:p>',
    ].join("");
    await appendXml(zip, runs);
  });
  const { markdown } = await importDocx(blob);
  expect(markdown).toContain('<font color="blue">Blue</font>');
  expect(markdown).toContain('<font color="red">Styled</font>');
});

const importXml = async (xml: string): Promise<{ markdown: string; losses: string[] }> =>
  importDocx(await patchDocx(await baseDocx(), async (zip) => { await appendXml(zip, xml); }));

test("[DOC-89] prepared import handles empty paragraphs, bordered text, page breaks with attrs, and missing styles part", async () => {
  const { markdown } = await importXml([
    "<w:p></w:p>",
    '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6"/></w:pBdr></w:pPr><w:r><w:t>Bordered</w:t></w:r></w:p>',
    '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6"/></w:pBdr></w:pPr><w:r><w:t xml:space="preserve"> Spaced</w:t></w:r></w:p>',
    '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6"/></w:pBdr></w:pPr><w:r><w:br w:clear="all" w:type="page"/></w:r></w:p>',
  ].join(""));
  expect(markdown).not.toContain("---");
  expect(markdown).toContain("Bordered");
  expect(markdown).toContain("Spaced");

  const noStyles = await patchDocx(await baseDocx("NoStyles"), async (zip) => {
    zip.remove("word/styles.xml");
    await Promise.resolve();
  });
  expect((await importDocx(noStyles)).markdown).toBe("NoStyles");
});

test("[DOC-89] shaped import handles tight checkboxes, monospace with bookmarks, non-monospace fonts, styleId code and empty runs", async () => {
  const { markdown } = await importXml([
    "<w:p><w:r><w:t>☑Done</w:t></w:r></w:p>",
    "<w:p><w:r><w:t>☐ Todo</w:t></w:r></w:p>",
    '<w:p><w:bookmarkStart w:id="0" w:name="b1"/><w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/></w:rPr><w:t>codeLine()</w:t></w:r><w:bookmarkEnd w:id="0"/></w:p>',
    '<w:p><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/></w:rPr><w:t>PlainArial</w:t></w:r></w:p>',
    '<w:p><w:pPr><w:pStyle w:val="Code"/></w:pPr><w:r><w:t>byStyleId()</w:t></w:r></w:p>',
    "<w:p><w:r></w:r></w:p>",
    '<w:p><w:bookmarkStart w:id="1" w:name="b2"/><w:bookmarkEnd w:id="1"/></w:p>',
  ].join(""));
  expect(markdown).toContain("- [x] Done");
  expect(markdown).toContain("- [ ] Todo");
  expect(markdown).toContain("```\ncodeLine()\n```");
  expect(markdown).toContain("\nPlainArial\n");
  expect(markdown).toContain("```\nbyStyleId()\n```");
});

test("[DOC-89] word import round-trips 10+ footnotes, ignores non-footnote lines and keeps blank lines in code", async () => {
  const refs = Array.from({ length: 10 }, (_, idx) => `W${String(idx + 1)}[^n${String(idx + 1)}]`).join(" ");
  const defs = Array.from({ length: 10 }, (_, idx) => `[^n${String(idx + 1)}]: Body ${String(idx + 1)}`).join("\n\n");
  const blob = await baseDocx(`${refs}\n\n\`\`\`\nfirst\n\nsecond\n\`\`\`\n\n${defs}`);
  const { markdown } = await importDocx(blob);

  expect(markdown).toContain("W10[^");
  expect(markdown).toContain("Body 10");
  expect(markdown).toContain("```\nfirst\n\nsecond\n```");

  const fakeNote = await patchDocx(await baseDocx(), async (zip) => {
    const body = [
      '<w:p><w:r><w:t>See 1. fake </w:t></w:r><w:hyperlink w:anchor="footnote-ref-1"><w:r><w:t>↑</w:t></w:r></w:hyperlink></w:p>',
      '<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>item </w:t></w:r><w:hyperlink w:anchor="footnote-ref-1"><w:r><w:t>↑</w:t></w:r></w:hyperlink><w:r><w:t> tail</w:t></w:r></w:p>',
    ].join("");
    await appendXml(zip, body);
  });
  const fake = await importDocx(fakeNote);
  expect(fake.markdown).toContain("See 1. fake");
  expect(fake.markdown).toContain("tail");
  expect(fake.markdown).not.toContain("[^note1]:");
});

const zipText = async (zip: JSZip, name: string): Promise<string> => (await zip.file(name)?.async("string")) ?? "";

test("[DOC-89] word import drops embedded images, reports image loss and mammoth warnings", async () => {
  const blob = await patchDocx(await baseDocx("Pic"), async (zip) => {
    zip.file("word/media/image1.png", PNG_1X1);
    const rels = await zipText(zip, "word/_rels/document.xml.rels");
    const extraRel = '<Relationship Id="rImg1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>';
    zip.file("word/_rels/document.xml.rels", rels.replace("</Relationships>", `${extraRel}</Relationships>`));
    const drawing =
      '<w:p><w:r><w:drawing><wp:inline><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:blipFill><a:blip r:embed="rImg1"/></pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
    await appendXml(zip, `${drawing}<w:p><w:unknownElement/></w:p>`);
  });
  const { markdown, losses } = await importDocx(blob);
  expect(markdown).toBe("Pic");
  expect(losses).toContain("Images were dropped.");
  expect(losses.some((msg) => msg.includes("unknownElement"))).toBe(true);
});
