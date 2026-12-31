import { type Answer, DECK_EXPORTS, type Printout } from "@agentpages/protocol";
import { slidesType } from "@agentpages/slides";
import { expect, test } from "vitest";
import { type FakeRenderer, PICTURE, rendererOf, type Shown } from "./support/renderer.ts";
import { docWorld } from "./support/doc-world.ts";
import { DOWNLOAD } from "./support/downloads.ts";
import { ask, call, failureOf, HOST_REQUEST, HTML, op, PAGE, PUBLISHED, world } from "./support/store.ts";
import { DECK_PORTS } from "./support/stored-deck.ts";
import { storePage } from "./support/stored-page.ts";

const PRINTOUT: Printout = { seq: 4, parts: ["s1", "s2"], sheets: ["s1"], sheet: { width: 1920, height: 1080 }, losses: ["Notes are left out: slide 1 (s1)."] };

const laidOut = (printout: Partial<Printout> = {}): Shown => ({ ...PICTURE, printout: { ...PRINTOUT, ...printout } });

interface Asked {
  format?: string;
  part?: string;
  notes?: true;
}

/** The answer to an export of a deck, and what the Store asked its browser for. */
const exporting = async (answer: Shown, asked: Asked = {}): Promise<{ answer: Answer; jobs: FakeRenderer["jobs"] }> => {
  const { renderer, jobs } = rendererOf(answer);
  const { target } = await storePage({ type: slidesType(HTML), ports: { ...DECK_PORTS, renderer } });
  const params = { pageId: PAGE, opId: op(50), fileId: "deck", name: "Deck", format: "pdf", ...asked };
  return { answer: await call(target, ["pages_export", params]), jobs };
};

test.each<Asked>([{}, { part: "s1" }])("[FILES-14] [DECK-91] [DECK-95] a deck is printed as its view lays it out, of the part in %j, and says what the file lacks", async (asked) => {
  const { answer, jobs } = await exporting(laidOut(), asked);

  expect(answer).toMatchObject({ kind: "result", result: { file: { id: "deck", mimeType: "application/pdf" }, losses: PRINTOUT.losses } });
  expect(jobs).toMatchObject([{ pageId: PAGE, print: { as: "pdf" } }]);
  expect(jobs[0]?.part).toBe(asked.part);
});

test("[FILES-15] [DECK-93] [DECK-96] a deck is a PDF with its notes, or a ZIP of the PNG of each slide", async () => {
  const [notes, png] = [await exporting(laidOut(), { notes: true }), await exporting(laidOut(), { format: "png" })];

  expect([notes.jobs[0]?.print, png.jobs[0]?.print]).toStrictEqual([{ as: "pdf", notes: true }, { as: "png" }]);
  expect(png.answer).toMatchObject({ kind: "result", result: { file: { mimeType: "application/zip" } } });
});

test("[FILES-15] notes are of a pdf only, and a page whose view lays out nothing has no png", async () => {
  const answers = [await exporting(laidOut(), { format: "png", notes: true }), await exporting(PICTURE, { format: "png" })];

  expect(answers.map(({ answer }) => failureOf(answer))).toMatchObject([
    { error: "InvalidParams", message: "notes: only a pdf has notes. Ask for format pdf, or leave notes out." },
    { error: "InvalidParams", message: "format: png is a file of the sheets that a view lays out, and this page has none. Ask for pdf." },
  ]);
});

test("[FILES-15] [DECK-108] a deck is a PowerPoint file that its view makes in the renderer, which says what the file lacks", async () => {
  const losses = ["Element opacity: slide 1 (s1)."];
  const { answer, jobs } = await exporting({ ...PICTURE, data: "UEsDBA==", losses }, { format: "pptx", part: "s1" });

  expect(jobs).toMatchObject([{ pageId: PAGE, export: "pptx", part: "s1" }]);
  expect(jobs[0]?.print).toBeUndefined();
  expect(answer).toMatchObject({ kind: "result", result: { file: { mimeType: DECK_EXPORTS.pptx.mimeType, size: 4 }, losses } });
});

test("[FILES-15] a view that makes no file leaves none as invalid params", async () => {
  const { answer } = await exporting(PICTURE, { format: "pptx" });

  expect(failureOf(answer)).toMatchObject({ error: "InvalidParams", message: "The view of this page makes no file of this format. Ask for another format." });
});

test("[DECK-97] there is no pptx of an empty deck or of a slide that is not there", async () => {
  const empty = await exporting({ ...PICTURE, inspection: { seq: 4, parts: [], reports: [] } }, { format: "pptx" });
  const missing = await exporting({ ...PICTURE, inspection: { seq: 4, parts: ["s1", "s2"], reports: [] } }, { format: "pptx", part: "s9" });

  expect([empty, missing].map(({ answer }) => failureOf(answer))).toMatchObject([
    { error: "InvalidParams", message: "The page shows no part, so there is no file of it to make." },
    { error: "NotFound", message: "The page has no part s9. Its parts are s1, s2." },
  ]);
});

test("[DECK-97] there is no file of a deck that shows nothing, of a slide that is not there, or of a part of a view that lays out none", async () => {
  const answers = [await exporting(laidOut({ sheets: [] })), await exporting(laidOut({ sheets: [] }), { part: "s9" }), await exporting(PICTURE, { part: "s1" })];

  expect(answers.map(({ answer }) => failureOf(answer))).toMatchObject([
    { error: "InvalidParams", message: "The page shows no part, so there is no file of it to make." },
    { error: "NotFound", message: "The page has no part s9. Its parts are s1, s2." },
    { error: "InvalidParams", message: "This page has no parts. Leave `part` out to see all of it." },
  ]);
});

test("[FILES-15] notes with a non-pdf format is refused before page lookup and access checks", async () => {
  const { renderer, jobs } = rendererOf(laidOut());
  const target = world({ ports: { renderer } });
  const notes = { format: "png", notes: true };
  const refusal = { error: "InvalidParams", message: "notes: only a pdf has notes. Ask for format pdf, or leave notes out." };
  const { url } = await storePage({ type: slidesType(HTML), ports: { ...DECK_PORTS, renderer } });

  expect(failureOf(await call(target, ["pages_export", { pageId: PAGE, opId: op(51), fileId: "x", name: "x", ...notes }]))).toMatchObject(refusal);
  expect(failureOf(await ask(target, { method: DOWNLOAD, params: notes, url: "https://pages.test/p/missing/secret" }))).toMatchObject(refusal);
  expect(failureOf(await target.view({ method: DOWNLOAD, params: notes, url, principal: { kind: "render", pageId: PAGE }, requestId: HOST_REQUEST }))).toMatchObject(refusal);
  expect(jobs).toStrictEqual([]);
});

test("[FILES-15] a document has no png without opening a browser, and an html page prints as a page", async () => {
  const { renderer, jobs } = rendererOf(PICTURE);
  const doc = await docWorld({ renderer });
  const refused = await doc.agent("pages_export", { opId: op(52), fileId: "x", name: "x", format: "png" });
  const html = world({ ports: { renderer } });
  await call(html, PUBLISHED);
  const printed = await call(html, ["pages_export", { pageId: PAGE, opId: op(53), fileId: "p", name: "p", format: "pdf" }]);

  expect(refused).toMatchObject({ error: "InvalidParams", message: "format: png is a file of the sheets that a view lays out, and this page has none. Ask for pdf." });
  expect(jobs).toMatchObject([{ pageId: PAGE, print: "page" }]);
  expect(printed).toMatchObject({ kind: "result", result: { file: { mimeType: "application/pdf" } } });
});
