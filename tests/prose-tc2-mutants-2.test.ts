import { againOf, chipsIn, DAY_PATTERN, edit, insertBlocks, parseMarkdown, printMarkdown, proseModel, read, schema } from "@agentpages/prose";
import { DOC_IMPORT, type DocNames, type LiveDocument } from "@agentpages/protocol";
import JSZip from "jszip";
import { expect, test } from "vitest";
import { counting, docFrom, done, NAMES, refused } from "./support/prose.ts";
import { doneBy, idAt, kept, keyOf, mergedInto, readText, worked, writtenAs } from "./support/prose-live.ts";
import { stepsOf } from "./support/steps.ts";

const STAMP = "2026-09-29T00:00:00.000Z";
const TINY_PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgAAIAAAUAAQ2tLQAAAABJRU5ErkJggg==", "base64");

const filesApi = (): NonNullable<typeof proseModel.files> => {
  const api = proseModel.files;
  if (api === undefined) throw new Error("files api missing");
  return api;
};

const exportDoc = (doc: LiveDocument, format: "docx" | "md"): ReturnType<NonNullable<typeof proseModel.files>["export"]> =>
  filesApi().export(doc, { format, names: NAMES, at: STAMP });

const zipText = async (zip: JSZip, path: string): Promise<string> => (await zip.file(path)?.async("string")) ?? "";

const zipEntry = async (blob: Uint8Array, path: string): Promise<string> => zipText(await JSZip.loadAsync(blob), path);

const mutateZip = async (blob: Uint8Array, editZip: (zip: JSZip) => Promise<void>): Promise<Uint8Array> => {
  const zip = await JSZip.loadAsync(blob);
  await editZip(zip);
  return zip.generateAsync({ type: "uint8array" });
};

const replacePart = async (zip: JSZip, [path, from, to]: [string, string, string]): Promise<void> => {
  zip.file(path, (await zipText(zip, path)).replace(from, to));
};

const addBodyXml = (zip: JSZip, snippet: string): Promise<void> => replacePart(zip, ["word/document.xml", "<w:sectPr", `${snippet}<w:sectPr`]);

const readImported = async (blob: Uint8Array): Promise<{ markdown: string; losses: string[] }> => {
  const { update, losses } = worked(await filesApi().import({ format: DOC_IMPORT, blob }));
  const lines = readText({ session: "imp", parts: [update] }).split("\n");
  return { markdown: lines.filter((line) => !line.startsWith("@")).join("\n"), losses };
};

const liveOfNode = (doc: ReturnType<typeof schema.node>): LiveDocument => {
  const live = kept();
  mergedInto(live, doneBy(live, (text) => { insertBlocks(text, [0, doc.children]); }));
  return live;
};

const editOk = (result: ReturnType<typeof edit>): Extract<ReturnType<typeof edit>, { transform: unknown }> => {
  if ("refusal" in result) throw new Error(result.refusal.message);
  return result;
};

const readOk = (result: ReturnType<typeof read>): string => {
  if ("refusal" in result) throw new Error(result.refusal.message);
  return result.text;
};

const RICH_NAMES: DocNames = {
  tabs: [{ id: "t1", name: "  Budget  " }, { id: "t2", name: "Plan" }],
  enums: [
    { id: "status", name: "Status", options: [{ id: "o1", name: "Done" }] },
    { id: "prio", name: "Prio", options: [{ id: "p1", name: "High" }] },
  ],
  people: [{ id: "ann", name: "Ann" }],
  me: "kim",
};

test("[PROSE-44] [PROSE-16] day pattern rejects trailing text and quick markdown printing avoids full printer for plain blocks", () => {
  expect([DAY_PATTERN.test("2026-09-29extra"), DAY_PATTERN.test("extra2026-09-29")]).toStrictEqual([false, false]);
  const para = schema.nodes.textblock.create({ kind: "paragraph" }, schema.text("hello"));
  const bullet = schema.nodes.textblock.create({ kind: "bullet" }, schema.text("hello"));
  const quote = schema.nodes.textblock.create({ kind: "quote" }, schema.text("hello"));
  const paraEscaped = schema.nodes.textblock.create({ kind: "paragraph" }, schema.text("hello*"));

  const h1 = schema.nodes.textblock.create({ kind: "heading", level: 1 }, schema.text("hello"));
  const chk = schema.nodes.textblock.create({ kind: "check", checked: true }, schema.text("hello"));
  const ord = schema.nodes.textblock.create({ kind: "ordered", start: 2 }, schema.text("hello"));
  const tog = schema.nodes.textblock.create({ kind: "toggle" }, schema.text("hello"));

  expect([para, bullet, quote, h1, chk, ord].map((node) => stepsOf(() => { printMarkdown([node]); }) < 200)).toStrictEqual([true, true, true, true, true, true]);
  expect(stepsOf(() => { printMarkdown([para, para]); })).toBeLessThan(550);
  expect(stepsOf(() => { printMarkdown([para, para]); })).toBeLessThan(stepsOf(() => { printMarkdown([paraEscaped, paraEscaped]); }) / 2);
  expect([printMarkdown([tog]), printMarkdown([schema.nodes.divider.create({ id: "d1" })])]).toStrictEqual(["<details><summary>hello</summary></details>", "---"]);
});

test("[DOC-89] [FILES-15] word export keeps trailing body outside footnotes, indents ordered levels, aligns paragraphs, fills yellow cells, and pads empty cells", async () => {
  const noteDoc = schema.node("doc", null, [
    schema.nodes.textblock.create({ kind: "footnote", id: "fn1" }, schema.text("Note text")),
    schema.nodes.textblock.create({ kind: "paragraph" }, schema.text("After note")),
    schema.nodes.textblock.create({ kind: "paragraph", align: "left" }, schema.text("L")),
    schema.nodes.textblock.create({ kind: "paragraph", align: "right" }, schema.text("R")),
    schema.nodes.textblock.create({ kind: "paragraph", align: "justify" }, ["orange", "yellow", "green", "blue", "purple", "gray"].map((color) => schema.text("x", [schema.marks.color.create({ color })]))),
  ]);
  const noteExp = worked(await exportDoc(liveOfNode(noteDoc), "docx"));
  const noteBody = await zipEntry(noteExp.blob, "word/document.xml");
  expect([noteExp.losses, ["After note", "E37400", "B06000", "188038", "1967D2", "8430CE", "5F6368", 'w:jc w:val="left"', 'w:jc w:val="right"', 'w:jc w:val="both"'].every((token) => noteBody.includes(token))]).toStrictEqual([[], true]);
  expect(await zipEntry(noteExp.blob, "word/footnotes.xml")).not.toContain("After note");

  const numbering = await zipEntry(worked(await exportDoc(writtenAs("1. First"), "docx")).blob, "word/numbering.xml");
  expect(['w:left="360"', 'w:left="3240"', 'w:val="%1."', 'w:val="%9."'].every((token) => numbering.includes(token))).toBe(true);

  const table = schema.node("table", { id: "t0", header: false }, [
    schema.node("row", { id: "r0" }, [schema.node("cell", { column: "c0", color: "yellow", colspan: 2, width: 120 }, [schema.nodes.textblock.create(null, schema.text("Hi"))])]),
    schema.node("row", { id: "r1" }, [schema.node("cell", { column: "c0", color: "purple" }, [schema.nodes.textblock.create(null, schema.text("A"))]), schema.node("cell", { column: "c1", color: "gray" }, [])]),
    schema.node("row", { id: "r2" }, [schema.node("cell", { column: "c0", color: "orange" }, [schema.nodes.textblock.create(null, schema.text("B"))]), schema.node("cell", { column: "c1", color: "green" }, [schema.nodes.textblock.create(null, schema.text("C"))])]),
    schema.node("row", { id: "r3" }, [schema.node("cell", { column: "c0", color: "blue" }, [schema.nodes.textblock.create(null, schema.text("D"))]), schema.node("cell", { column: "c1", color: "red" }, [schema.nodes.textblock.create(null, schema.text("E"))])]),
  ]);
  const tableExp = worked(await exportDoc(liveOfNode(schema.node("doc", null, [table])), "docx"));
  expect(tableExp.losses).toStrictEqual([]);
  const tableXml = await zipEntry(tableExp.blob, "word/document.xml");
  expect(["FCE8E6", "FEEFE3", "FEF7E0", "E6F4EA", "E8F0FE", "F3E8FD", "F1F3F4"].every((hex) => tableXml.includes(hex))).toBe(true);
  expect(tableXml.match(/<w:tc>.*?<\/w:tc>/gsu)?.every((cell) => cell.includes("<w:p"))).toBe(true);

  const mdLosses = worked(await exportDoc(writtenAs('<font color="red">r</font> <mark color="yellow">y</mark>'), "md")).losses;
  expect(mdLosses).toContain("Text colours were dropped.");
  expect(mdLosses).toContain("Highlights were dropped.");
});

test("[DOC-89] word import handles mid-text checkboxes, styleName code, hyperlinks, attributed runs/dividers, and clean image losses", async () => {
  const base = worked(await exportDoc(writtenAs("Intro"), "docx")).blob;
  const rich = await mutateZip(base, async (zip) => {
    await replacePart(zip, ["word/styles.xml", "</w:styles>", '<w:style w:type="paragraph" w:styleId="MyBlock"><w:name w:val="Source Code"/></w:style></w:styles>']);
    await addBodyXml(
      zip,
      [
        "<w:p><w:r><w:t>Done ☑</w:t></w:r></w:p>",
        '<w:p><w:pPr><w:pStyle w:val="MyBlock"/></w:pPr><w:r><w:t>namedCode()</w:t></w:r></w:p>',
        '<w:p><w:hyperlink w:anchor="top"><w:r><w:t>☐ link</w:t></w:r></w:hyperlink></w:p>',
        '<w:p><w:r w:rsidR="00123456"><w:rPr><w:color w:val="C5221F"/></w:rPr><w:t>AttrRed</w:t></w:r></w:p>',
        '<w:p w:rsidR="00123456"><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6"/></w:pBdr></w:pPr></w:p>',
        '<w:p><w:pPr><w:pStyle w:val="Code"/></w:pPr><w:r><w:t>line1</w:t></w:r></w:p>',
        '<w:p><w:pPr><w:pStyle w:val="Code"/></w:pPr></w:p>',
        '<w:p><w:pPr><w:pStyle w:val="Code"/></w:pPr><w:r><w:t>line2</w:t></w:r></w:p>',
      ].join(""),
    );
  });
  const imported = await readImported(rich);
  expect(imported.markdown).toContain("Done ☑");
  expect(imported.markdown).not.toContain("- [x]");
  expect(imported.markdown).toContain("```\nnamedCode()\n```");
  expect(imported.markdown).toContain("[☐ link](#top)");
  expect(imported.markdown).toContain('<font color="red">AttrRed</font>');
  expect(imported.markdown).toContain("---");
  expect(imported.markdown).toContain("```\nline1\n\nline2\n```");

  const imgOnly = await mutateZip(base, async (zip) => {
    zip.file("word/media/p1.png", TINY_PNG);
    await replacePart(zip, [
      "word/_rels/document.xml.rels",
      "</Relationships>",
      '<Relationship Id="rP1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/p1.png"/></Relationships>',
    ]);
    await addBodyXml(
      zip,
      '<w:p><w:r><w:drawing><wp:inline><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:blipFill><a:blip r:embed="rP1"/></pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>',
    );
  });
  expect((await readImported(imgOnly)).losses).toStrictEqual(["Images were dropped."]);
});

const orderedNumId = (xml: string): string => {
  const match = xml.match(/<w:numId w:val="(\d+)"\/>/u)?.[1];
  if (match === undefined) throw new Error("Missing numId");
  return match;
};

test("[DOC-89] word import converts two-digit footnote definitions and ignores ordered items with trailing text", async () => {
  const refs = Array.from({ length: 10 }, (_, idx) => `W${String(idx + 1)}[^f${String(idx + 1)}]`).join(" ");
  const defs = Array.from({ length: 10 }, (_, idx) => `[^f${String(idx + 1)}]: Def ${String(idx + 1)}`).join("\n\n");
  const ten = await readImported(worked(await exportDoc(writtenAs(`${refs}\n\n${defs}`), "docx")).blob);
  expect(ten.markdown).toMatch(/\[\^[^\]]+\]: Def 10/u);
  expect(ten.markdown).not.toContain("footnote-ref-10");

  const listBase = worked(await exportDoc(writtenAs("1. Start"), "docx")).blob;
  const numId = orderedNumId(await zipEntry(listBase, "word/document.xml"));
  const fake = await mutateZip(listBase, async (zip) => {
    await addBodyXml(zip, `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="${numId}"/></w:numPr></w:pPr><w:r><w:t>item </w:t></w:r><w:hyperlink w:anchor="footnote-ref-2"><w:r><w:t>↑</w:t></w:r></w:hyperlink><w:r><w:t> tail</w:t></w:r></w:p>`);
  });
  expect((await readImported(fake)).markdown).toContain("2. item [↑](#footnote-ref-2) tail");
});

test("[PROSE-19] [PROSE-26] [PROSE-44] linking different footnotes in again is refused", () => {
  const live = writtenAs("a[^1]\n\n[^1]: one");
  const update = doneBy(live, (text, yjs) => {
    const first = idAt(text, 1);
    text.insertEmbed(2, { kind: "footnote", note: "other" });
    againOf(yjs).set(keyOf(idAt(text, 2)), `1.${keyOf(first)}`);
  });
  expect(proseModel.merge(live, { update, by: { id: "user" } })).toMatchObject({ ok: false, refusal: { error: "InvalidParams", message: expect.stringContaining("others than they read") as unknown } });
});

test("[PROSE-44] escaped chip after an unescaped chip in earlier text stays plain text", () => {
  const parsed = parseMarkdown("lead \\:date[2026-09-29]\n\n:date[2026-09-29]\n\n:date[ 2026-09-30 ]\n\n:tab[id=wrong]");
  expect(chipsIn(schema.node("doc", null, parsed.blocks))).toHaveLength(3);
  expect(parsed.blocks[0]?.textContent).toBe("lead :date[2026-09-29]");
  expect(parsed.blocks[3]?.firstChild?.attrs.tab).toBe("id=wrong");
});

test("[PROSE-44] [DOC-37] [DOC-38] chip settling trims names and attributes, matches ids and me, and preserves existing gone chips", () => {
  const base = schema.node("doc", null, [
    schema.nodes.textblock.create({ id: "a0" }, [schema.node("tab", { tab: "gone-tab" }), schema.text(" keep")]),
  ]);
  const res = editOk(
    edit(base, {
      ops: [{ op: "insert", at: { find: "keep" }, side: "after", content: { markdown: ' :tab[Budget] :tab[Wrong]{id=t2} :pick[o1]{enum=" status "} :mention[]{id=kim}' } }],
      random: counting(),
      names: RICH_NAMES,
      by: { id: "agent" },
    }),
  );
  expect(res.notices).toStrictEqual([]);
  expect(chipsIn(res.transform.doc).map(({ node }) => [node.type.name, { ...node.attrs }])).toStrictEqual([
    ["tab", { tab: "gone-tab" }],
    ["tab", { tab: "t1" }],
    ["tab", { tab: "t2" }],
    ["pick", { enum: "status", option: "o1" }],
    ["mention", { id: "kim" }],
  ]);
});

test("[PROSE-44] [DOC-37] [DOC-38] chip errors report missing lists, empty lists, missing tabs, and malformed chip syntax", () => {
  const bad = editOk(
    edit(docFrom("Start"), {
      ops: [{ op: "insert", at: { root: true }, side: "end", content: { markdown: ":pick[Done]{enum=unknown} :tab[Missing] :mention[Bob] :pick[Done] :tab[] :tab[]{id}" } }],
      random: counting(),
      names: RICH_NAMES,
      by: { id: "agent" },
    }),
  );
  const notices = bad.notices.join("\n");
  expect(notices).toContain("There is no list unknown. Lists: status (Status), prio (Prio). Make one with state_commit in enums");
  expect(notices).toContain("There is no tab Missing. Tabs: t1 (  Budget  ), t2 (Plan)");
  expect(notices).toContain("A mention is :mention[me] or :mention[]{id=…} with an id read before");
  expect(notices).toContain("A dropdown names its list, as in :pick[Done]{enum=status}");
  expect(notices).toContain("A link to a tab is :tab[Name] or :tab[]{id=…}");

  const noEnums = editOk(
    edit(docFrom("Start"), {
      ops: [{ op: "insert", at: { root: true }, side: "end", content: { markdown: ":pick[Done]{enum=unknown}" } }],
      random: counting(),
      names: { ...RICH_NAMES, enums: [] },
      by: { id: "agent" },
    }),
  );
  expect(noEnums.notices.join("\n")).toContain("There is no list unknown. Lists: none. Make one with state_commit in enums");
});

test("[PROSE-44] inline atom insert, cyclic tab tree, substring search, and multi-place quotes work cleanly", () => {
  const inline = done(docFrom("Hello world"), { op: "insert", at: { find: "Hello" }, side: "after", content: { markdown: ":date[2026-09-29]" } }).doc;
  expect(inline.childCount).toBe(1);
  expect(chipsIn(inline)).toHaveLength(1);

  expect(
    readOk(
      read(docFrom("Hi"), {
        view: { kind: "tabs" },
        names: { ...NAMES, tabs: [{ id: "t1", name: "One", parent: "t2" }, { id: "t2", name: "Two", parent: "t1" }] },
      }),
    ),
  ).toContain("@t1 One");
  expect(readOk(read(docFrom("hello world"), { view: { kind: "search", text: "ell" }, names: NAMES }))).toContain("hello world");

  const insAll = done(docFrom("x and x"), { op: "insert", at: { find: "x", all: true }, side: "after", content: { text: "!" } }).doc;
  expect(insAll.textContent).toBe("x! and x!");

  const scoped = done(docFrom("x x\n\nx"), { op: "replace", target: { find: "x", within: "a0", all: true }, content: { text: "y" } }).doc;
  expect(scoped.children.map((node) => node.textContent)).toStrictEqual(["y y", "x"]);

  const chipScoped = done(docFrom(":date[2026-09-29]\n\n:date[2026-09-29] :date[2026-09-29]"), {
    op: "replace",
    target: { find: "2026-09-29", within: "a1", all: true },
    content: { markdown: "Z" },
  }).doc;
  expect(chipsIn(chipScoped)).toHaveLength(1);
  expect(chipScoped.children[1]?.textContent).toBe("Z Z");

  expect(done(docFrom("unique"), { op: "replace", target: { find: "unique", all: true }, content: { text: "changed" } }).doc.textContent).toBe("changed");
  expect(refused(docFrom("Hello"), { op: "replace", target: { find: "missing", all: true }, content: { text: "x" } }).code).toBe("find_none");
  expect(refused(docFrom("a a"), { op: "replace", target: { find: "a", nth: 1, all: true }, content: { text: "b" } }).message).toBe(
    "ops[0]: Send nth for one place, or all for every place, not both.",
  );
  const chipHeading = schema.node("doc", null, [schema.nodes.textblock.create({ id: "h1", kind: "heading", level: 1 }, [schema.node("tab", { tab: "t1" })])]);
  expect(JSON.stringify(read(chipHeading, { view: { kind: "block", id: "missing" }, names: RICH_NAMES }))).toContain(":tab[  Budget  ]{id=t1}");
});
