import { type Answer, type Printout, PROSE } from "@agentpages/protocol";
import { proseModel } from "@agentpages/prose";
import { slidesType } from "@agentpages/slides";
import { expect, test } from "vitest";
import { type FakeRenderer, PICTURE, rendererOf, type Shown } from "./support/renderer.ts";
import { call, failureOf, HTML, op, PAGE } from "./support/store.ts";
import { DECK_PORTS } from "./support/stored-deck.ts";
import { storePage } from "./support/stored-page.ts";

const PRINTOUT: Printout = { seq: 4, parts: ["s1", "s2"], sheets: ["s1"], sheet: { width: 1920, height: 1080 }, losses: ["Notes are left out: slide 1 (s1)."] };

const laidOut = (printout: Partial<Printout> = {}): Shown => ({ ...PICTURE, printout: { ...PRINTOUT, ...printout } });

/** The answer to an export of a deck to PDF by a Store that has documents too, of a part when one is named, and what the Store asked its browser for. */
const exporting = async (answer: Shown, part?: string): Promise<{ answer: Answer; jobs: FakeRenderer["jobs"] }> => {
  const { renderer, jobs } = rendererOf(answer);
  const models = new Map([...DECK_PORTS.models, [PROSE, proseModel]]);
  const { target } = await storePage({ type: slidesType(HTML), ports: { ...DECK_PORTS, models, renderer } });
  const asked = { pageId: PAGE, opId: op(50), fileId: "deck", name: "Deck.pdf", format: "pdf", ...(part !== undefined && { part }) };
  return { answer: await call(target, ["pages_export", asked]), jobs };
};

test.each([undefined, "s1"])("[DECK-91] [DECK-95] a deck is printed as its view lays it out, of the part %s, and says what the file lacks", async (part) => {
  const { answer, jobs } = await exporting(laidOut(), part);

  expect(answer).toMatchObject({ kind: "result", result: { file: { id: "deck", mimeType: "application/pdf" }, losses: PRINTOUT.losses } });
  expect(jobs).toMatchObject([{ pageId: PAGE, print: "view" }]);
  expect(jobs[0]?.part).toBe(part);
});

test("[DECK-97] there is no file of a deck that shows nothing, of a slide that is not there, or of a part of a view that lays out none", async () => {
  const answers = [await exporting(laidOut({ sheets: [] })), await exporting(laidOut({ sheets: [] }), "s9"), await exporting(PICTURE, "s1")];

  expect(answers.map(({ answer }) => failureOf(answer))).toMatchObject([
    { error: "InvalidParams", message: "The page shows no part, so there is no file of it to make." },
    { error: "NotFound", message: "The page has no part s9. Its parts are s1, s2." },
    { error: "InvalidParams", message: "This page has no parts. Leave `part` out to see all of it." },
  ]);
});
