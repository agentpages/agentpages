import { againOf, chipsIn, edit, insertBlocks, printMarkdown, proseModel, read, schema, stepsWritten, TEXT } from "@agentpages/prose";
import { DOC_IMPORT, type DocNames } from "@agentpages/protocol";
import JSZip from "jszip";
import { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { counting, docFrom, done, NAMES, refused } from "./support/prose.ts";
import { docFrom as yjsFrom, doneBy, idAt, kept, keyOf, mergedInto, refusalOf, save, worked, writtenAs } from "./support/prose-live.ts";

const clientOfUpdate = (update: Uint8Array): number => {
  const [client = 0] = Y.decodeStateVector(Y.encodeStateVectorFromUpdate(update)).keys();
  return client;
};

type FilesApi = NonNullable<typeof proseModel.files>;

const exportRaw = (document: ReturnType<typeof kept>, asked: unknown): ReturnType<FilesApi["export"]> => {
  const files = proseModel.files;
  if (files === undefined) throw new Error("No files");
  return files.export(document, asked);
};

const refusalMessage = (verdict: ReturnType<typeof refusalOf>): string =>
  typeof verdict === "object" && verdict !== null && "message" in verdict ? String(verdict.message) : "";

const withUnknownWordElement = async (blob: Uint8Array): Promise<Uint8Array> => {
  const zip = await JSZip.loadAsync(blob);
  const xml = (await zip.file("word/document.xml")?.async("string")) ?? "";
  zip.file("word/document.xml", xml.replace("<w:sectPr", "<w:p><w:r><w:unknownElement/><w:t>Extra</w:t></w:r></w:p><w:sectPr"));
  return new Uint8Array(await zip.generateAsync({ type: "uint8array" }));
};

const importFile = (format: string, blob: Uint8Array): ReturnType<FilesApi["import"]> => {
  const files = proseModel.files;
  if (files === undefined) throw new Error("No files");
  return files.import({ format, blob });
};

const textOfRead = (result: ReturnType<typeof read>): string => ("text" in result ? result.text : result.refusal.message);

const refusalCurrent = (result: ReturnType<typeof edit>): string => ("refusal" in result ? String(result.refusal.current) : "");

const applyStep = (doc: ReturnType<typeof docFrom>, step: (tr: Transform) => Transform): { yjs: Y.Doc; beforeChip: Y.ID; afterChip: Y.ID } => {
  const document = kept();
  mergedInto(document, doneBy(document, (text) => { insertBlocks(text, [0, doc.children]); }));
  const beforeChip = idAt(yjsFrom(proseModel.state(document)).getText(TEXT), 2);
  const update = doneBy(document, (text) => { stepsWritten(text, [[step(new Transform(doc))], { most: Infinity }]); });
  mergedInto(document, update);
  const yjs = yjsFrom(proseModel.state(document));
  return { yjs, beforeChip, afterChip: idAt(yjs.getText(TEXT), 2) };
};

const firstChip = (doc: ReturnType<typeof docFrom>): { from: number; to: number } => {
  const [chip] = chipsIn(doc);
  if (chip === undefined) throw new Error("No chip");
  return { from: chip.from, to: chip.from + 1 };
};

test("[FILES-15] [FILES-17] [DOC-89] files advertise docx import, reject bad export input without a leading colon, and reject non-docx or empty imports", async () => {
  expect(proseModel.files?.imports).toStrictEqual([DOC_IMPORT]);
  const badExport = refusalOf(await exportRaw(kept(), null));
  expect(badExport).toMatchObject({ error: "InvalidParams" });
  expect(refusalMessage(badExport).startsWith(":")).toBe(false);

  const blob = await withUnknownWordElement(worked(await exportRaw(writtenAs("Plan"), { format: "docx", names: NAMES, at: "2026-09-29T00:00:00.000Z" })).blob);
  expect(refusalOf(await importFile("md", blob))).toMatchObject({ error: "InvalidParams" });

  const imported = worked(await importFile(DOC_IMPORT, blob));
  expect(imported.losses.length).toBeGreaterThan(0);
  expect(clientOfUpdate(imported.update)).toBeGreaterThan(0);

  const emptyBlob = worked(await exportRaw(kept(), { format: "docx", names: NAMES, at: "2026-09-29T00:00:00.000Z" })).blob;
  expect(refusalOf(await importFile(DOC_IMPORT, emptyBlob))).toMatchObject({ error: "InvalidParams" });
});

test("[PROSE-44] chip atoms validate their string attributes in the schema", () => {
  expect(() => { schema.node("mention", { id: 1 }).check(); }).toThrow(RangeError);
  expect(() => { schema.node("pick", { enum: 1, option: "o1" }).check(); }).toThrow(RangeError);
  expect(() => { schema.node("pick", { enum: "status", option: 1 }).check(); }).toThrow(RangeError);
  expect(() => { schema.node("tab", { tab: 1 }).check(); }).toThrow(RangeError);
});

test("[PROSE-19] [PROSE-44] restoring a different footnote does not treat it as the same atom as the one it replaced", () => {
  const document = writtenAs("a[^1]\n\n[^1]: x");
  const earlier = [proseModel.state(document)];
  const replaced = worked(proseModel.edit(document, { edit: { ops: [{ op: "replace", target: { root: true }, content: { markdown: "b[^2]\n\n[^2]: y" }, force: true }], names: NAMES }, by: { id: "agent" }, maxUpdateBytes: 100_000 }));
  save(document, replaced.change);
  save(document, proseModel.restore(document, earlier));

  const yjs = yjsFrom(proseModel.state(document));
  expect(againOf(yjs).has(keyOf(idAt(yjs.getText(TEXT), 1)))).toBe(false);
});

test("[PROSE-19] [PROSE-44] remade chip tracking checks length, chip kind, offset in a mixed run, and per-chip pairing", () => {
  const one = docFrom("Ship :date[2026-09-29]");
  const chip = firstChip(one);
  expect(againOf(applyStep(one, (tr) => tr.replaceWith(chip.from, chip.to, [schema.node("date", { day: "2026-10-01" }), schema.text("!")])).yjs).size).toBe(0);
  expect(againOf(applyStep(one, (tr) => tr.replaceWith(chip.from, chip.to, [schema.node("tab", { tab: "t2" })])).yjs).size).toBe(0);

  const mixed = docFrom("ab:date[2026-09-29]");
  const mixedResult = applyStep(mixed, (tr) => tr.replaceWith(1, 4, [schema.text("cd"), schema.node("date", { day: "2026-10-01" })]));
  expect([...againOf(mixedResult.yjs).entries()]).toStrictEqual([[keyOf(mixedResult.afterChip), `1.${keyOf(mixedResult.beforeChip)}`]]);

  const pair = docFrom(":date[2026-09-29]:date[2026-09-30]");
  const pairValues = [...againOf(applyStep(pair, (tr) => tr.replaceWith(1, 3, [schema.node("date", { day: "2026-10-01" }), schema.node("date", { day: "2026-10-02" })])).yjs).values()];
  expect(pairValues).toHaveLength(1);
  expect(pairValues[0]).toMatch(/^2\./u);
});

test("[PROSE-6] since view collapses consecutive unchanged blocks after changed blocks into one gap", () => {
  const before = docFrom("One\n\nTwo\n\nThree\n\nFour");
  const after = done(
    before,
    { op: "replace", target: { find: "One" }, content: { text: "Uno" } },
    { op: "replace", target: { find: "Two" }, content: { text: "Dos" } },
  ).doc;
  const shown = textOfRead(read(after, { view: { kind: "since", revision: 0 }, since: before, names: NAMES }));

  expect(shown).toContain("Uno");
  expect(shown).toContain("Dos");
  expect(shown).toMatch(/\n@gap 2$/u);
});

test("[PROSE-44] labelled chip quotes only match on whole-word boundaries", () => {
  const doc = done(docFrom("Plan"), { op: "insert", at: { root: true }, side: "end", content: { markdown: "hello:date[2026-09-29]world" } }).doc;

  expect(refused(doc, { op: "replace", target: { find: "lo2026-09-29" }, content: { text: "x" } }).code).toBe("find_none");
});

test("[PROSE-44] [DOC-37] [DOC-38] chip naming resolves non-first people and enums, marks gone targets, escapes labels, and names chips in refusal current", () => {
  const names: DocNames = {
    tabs: [{ id: "t2", name: "A]B\nC" }],
    enums: [
      { id: "prio", name: "Prio", options: [{ id: "p1", name: "High" }] },
      { id: "status", name: "Status", options: [{ id: "o1", name: "To do" }, { id: "o2", name: "Done" }] },
    ],
    people: [{ id: "bob", name: "Bob" }, { id: "ann", name: "Ann" }],
    me: "kim",
  };
  const doc = schema.node("doc", null, [
    schema.nodes.textblock.create({ id: "a0" }, [
      schema.node("mention", { id: "ann" }),
      schema.text(" "),
      schema.node("mention", { id: "ghost" }),
      schema.text(" "),
      schema.node("pick", { enum: "status", option: "o2" }),
      schema.text(" "),
      schema.node("pick", { enum: "status", option: "missing" }),
      schema.text(" "),
      schema.node("pick", { enum: "gone", option: "o1" }),
      schema.text(" "),
      schema.node("tab", { tab: "t2" }),
    ]),
  ]);

  const shown = textOfRead(read(doc, { view: { kind: "document" }, names }));
  expect(shown).toContain(":mention[Ann]{id=ann} :mention[]{id=ghost gone} :pick[Done]{enum=status} :pick[]{enum=status gone} :pick[]{enum=gone gone} :tab[A B C]{id=t2}");

  const failed = edit(doc, { ops: [{ op: "replace", target: { blocks: ["a0"] }, content: { text: "x" }, ifHash: "00000000" }], random: counting(), names, by: { id: "agent" } });
  expect(refusalCurrent(failed)).toContain(":tab[A B C]{id=t2}");
});

test("[DOC-34] table printing drops blank blocks in a cell and turns bare newlines into line breaks", () => {
  const table = schema.node("table", { id: "a0", header: true }, [
    schema.node("row", { id: "r0" }, [
      schema.node("cell", { column: "c0" }, [
        schema.nodes.textblock.create(),
        schema.nodes.textblock.create(null, [schema.text("Hi")]),
      ]),
      schema.node("cell", { column: "c1" }, [
        schema.nodes.textblock.create(null, [schema.text("a\nb")]),
      ]),
    ]),
  ]);

  expect(printMarkdown([table])).toContain("| Hi | a<br>b |");
});
