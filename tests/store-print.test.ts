import type { Printout, ViewPrintParams } from "@agentpages/protocol";
import { type Picture, printed } from "@agentpages/server";
import { expect, test } from "vitest";
import { PICTURE, rendererOf } from "./support/renderer.ts";
import { PAGE } from "./support/store.ts";

const PRINTOUT: Printout = { seq: 4, parts: ["s1", "s2"], sheets: ["s1"], sheet: { width: 1920, height: 1080 }, losses: ["Notes are left out: slide 1 (s1)."] };

const PAGE_NOW = { pageId: PAGE, url: "https://pages.test/p/page/secret", version: 3 };

type Answer = Parameters<typeof rendererOf>[0];

const laidOut = (printout: Partial<Printout> = {}): Picture => ({ ...PICTURE, printout: { ...PRINTOUT, ...printout } });

const PDF: ViewPrintParams = { as: "pdf" };

const fileOf = (answer: Answer, print: ViewPrintParams = PDF): ReturnType<typeof printed> => printed(rendererOf(answer).renderer, { page: PAGE_NOW, print });

test.each<[ViewPrintParams, string]>([
  [{ as: "pdf", notes: true }, "application/pdf"],
  [{ as: "pdf", part: "s1" }, "application/pdf"],
  [{ as: "png" }, "application/zip"],
  [{ as: "png", part: "s1" }, "image/png"],
])("[DECK-97] a file is made of the page as it is now, as it was asked for, and says what it lacks: %o", async (print, mimeType) => {
  const { renderer, jobs } = rendererOf(laidOut());
  const made = await printed(renderer, { page: PAGE_NOW, print });

  expect(made).toStrictEqual({ ok: true, value: { bytes: new Uint8Array(Buffer.from(PICTURE.data, "base64")), mimeType, losses: PRINTOUT.losses } });
  expect(jobs).toMatchObject([{ ...PAGE_NOW, parts: [], print }]);
});

test("[DECK-97] there is no file of a page that shows nothing, of a part that is not there, or of a page without parts", async () => {
  const nothing = laidOut({ sheets: [] });

  expect(await fileOf(nothing)).toMatchObject({ refusal: { error: "InvalidParams", message: "The page shows no part, so there is no file of it to make." } });
  expect(await fileOf(nothing, { as: "png", part: "s9" })).toMatchObject({ refusal: { error: "NotFound", message: "The page has no part s9. Its parts are s1, s2." } });
  expect(await fileOf(PICTURE)).toMatchObject({ refusal: { error: "InvalidParams", message: expect.stringContaining("no parts") as unknown } });
});

test.each<[string, Answer]>([
  ["LimitExceeded", { kind: "overrun" }],
  ["RateLimited", { kind: "busy", retryAfterMs: 700 }],
  ["Unavailable", new Error("The browser is gone.")],
])("[DECK-97] [RENDER-17] a file that could not be made is %s, as a picture is", async (error, answer) => {
  expect(await fileOf(answer)).toMatchObject({ ok: false, refusal: { error } });
});
