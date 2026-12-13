import { beforeEach, expect, test, vi } from "vitest";
import { answered, message, pass, requestTo, saying, taking, watched } from "./support/render-page.ts";

beforeEach(() => {
  vi.useFakeTimers();
  return () => vi.useRealTimers();
});

test("[RENDER-11] a picture is taken once the page is loaded and has asked for nothing for 500 ms", async () => {
  const { calls, picture, taken } = taking({}, { y: 30 });
  await pass(500);
  const before = [...calls];
  await pass(499);
  const early = taken();
  await pass(1);

  expect(before).toStrictEqual(["loaded", "scrollTo 30"]);
  expect(early).toBe(false);
  expect(calls).toStrictEqual(["loaded", "scrollTo 30", "scrollTo 30", "capture", "measure"]);
  await expect(picture).resolves.toStrictEqual({ data: "UE5H", settled: true, page: { width: 800, height: 2000 }, diagnostics: [], diagnosticsTruncated: false });
});

test("[RENDER-11] a request that is pending holds the picture back until 500 ms after its end", async () => {
  const { picture, emit, taken } = taking();
  const [first, second] = [requestTo("https://a.test/"), requestTo("https://b.test/", "net::ERR_FAILED")];
  await pass(900);
  emit("request", first);
  emit("request", second);
  await pass(3000);
  emit("requestfinished", first);
  await pass(3000);
  emit("requestfailed", second);
  await pass(499);
  const early = taken();
  await pass(1);

  expect(early).toBe(false);
  expect(taken()).toBe(true);
  await expect(picture).resolves.toMatchObject({ settled: true });
});

test("[RENDER-11] a request that comes and goes starts the 500 ms anew", async () => {
  const { emit, taken } = taking();
  await pass(900);
  emit("request", requestTo("https://a.test/"));
  const request = requestTo("https://b.test/");
  emit("request", request);
  emit("requestfinished", request);
  await pass(1000);

  expect(taken()).toBe(false);
});

test("[RENDER-12] a picture of a page that does not settle is taken all the same, after settleTimeoutMs", async () => {
  const { picture, emit, taken } = taking();
  emit("request", requestTo("https://a.test/"));
  await pass(9999);
  const early = taken();
  await pass(1);

  expect(early).toBe(false);
  await expect(picture).resolves.toMatchObject({ settled: false, data: "UE5H" });
});

const INSPECTION = { seq: 3, parts: ["s1", "s2"], reports: [{ part: "s2", findings: [], truncated: false }] };

test("[RENDER-27] a picture of a part is taken at once when the view has answered, with what it said", async () => {
  const { calls, picture } = taking({ inspect: saying(INSPECTION) }, { parts: ["s2"] });
  await pass(0);

  expect(calls).toStrictEqual(["loaded", "inspect s2", "scrollTo 0", "capture", "measure"]);
  await expect(picture).resolves.toMatchObject({ settled: true, data: "UE5H", inspection: INSPECTION });
});

test("[RENDER-26] a picture says nothing of the parts of a page whose view has none", async () => {
  const { picture } = taking({}, { parts: ["s2"] });
  await pass(0);

  expect(await picture).toStrictEqual({ data: "UE5H", settled: true, page: { width: 800, height: 2000 }, diagnostics: [], diagnosticsTruncated: false });
});

test("[RENDER-27] there is no picture of a part that the view did not show in time", async () => {
  const { calls, picture } = taking({ inspect: () => new Promise(() => {}) }, { parts: ["s2"] });
  await pass(10_000);

  await expect(picture).resolves.toBeUndefined();
  expect(calls).toStrictEqual(["loaded", "inspect s2"]);
});

const PRINTOUT = { seq: 3, parts: ["s1", "s2"], sheets: ["s2"], sheet: { width: 1920, height: 1080 }, losses: [] };

test("[VIEW-21] a file is made at once when the view has laid the page out, and comes with what it has", async () => {
  const { calls, picture } = taking({ print: () => Promise.resolve(PRINTOUT) }, { print: { as: "pdf", part: "s2" } });
  await pass(0);

  expect(calls).toStrictEqual(["loaded", "print pdf s2", "scrollTo 0", "file s2", "measure"]);
  expect(await picture).toStrictEqual({ data: "RklMRQ==", settled: true, page: { width: 800, height: 2000 }, printout: PRINTOUT, diagnostics: [], diagnosticsTruncated: false });
});

test.each([
  ["lays out nothing", { ...PRINTOUT, sheets: [] }],
  ["cannot lay it out", undefined],
])("[DECK-97] no file is made of a page whose view %s", async (_, printout) => {
  const { calls, picture } = taking({ print: () => Promise.resolve(printout) }, { print: { as: "png" } });
  await pass(0);

  expect((await picture)?.printout).toStrictEqual(printout);
  expect(calls).not.toContain("file");
});

test("[DECK-97] there is no file of a page that the view did not lay out in time", async () => {
  const { picture } = taking({ print: () => new Promise(() => {}) }, { print: { as: "png" } });
  await pass(10_000);

  await expect(picture).resolves.toBeUndefined();
});

test("[RENDER-12] a picture of a page whose fonts never load is taken all the same", async () => {
  const { picture } = taking({ loaded: () => new Promise(() => {}) });
  await pass(10_000);

  await expect(picture).resolves.toMatchObject({ settled: false });
});

test("[RENDER-17] a page that crashes fails its picture at once", async () => {
  const { picture } = taking({ loaded: () => Promise.reject(new Error("Target crashed")) });
  const failed = picture.catch(String);
  await pass(500);

  await expect(failed).resolves.toBe("Error: Target crashed");
});

test.each([
  [{ width: 0, height: 5 }, { width: 0, height: 5 }],
  [{ width: "800", height: -1 }, { width: 0, height: 0 }],
  [{ width: 1.5, height: Infinity }, { width: 0, height: 0 }],
  [{ width: null, height: { toString: () => "8" } }, { width: 0, height: 0 }],
])("[RENDER-6] a page that lies about its size is taken to have none: %o", async (said, size) => {
  const { picture } = taking({ measure: () => Promise.resolve(said) });
  await pass(1000);

  await expect(picture).resolves.toMatchObject({ page: size });
});

test("[RENDER-13] what a page throws and what it writes as an error are script errors", () => {
  const { watch, emit } = watched();
  emit("pageerror", new TypeError("no"));
  emit("console", message("it broke", { args: [{}] }));
  emit("console", message("careful", { type: "warning", args: [{}] }));
  emit("console", message("Failed to load resource: net::ERR_FAILED"));

  expect(watch.collected()).toStrictEqual({
    diagnostics: [
      { kind: "script-error", message: "TypeError: no" },
      { kind: "script-error", message: "it broke" },
    ],
    diagnosticsTruncated: false,
  });
});

const POLICY = `Connecting to 'https://api.test/' violates the following Content Security Policy directive: "connect-src 'self'".`;

test("[RENDER-14] a blocked request, one without a response and one with a bad status are failed requests", () => {
  const { watch, emit } = watched();
  emit("requestfailed", requestTo("https://cdn.test/a.js", "csp"));
  emit("requestfailed", requestTo("https://down.test/", "net::ERR_EMPTY_RESPONSE"));
  emit("requestfailed", requestTo("https://odd.test/"));
  emit("response", answered("https://a.test/399", 399));
  emit("response", answered("https://a.test/400", 400));
  emit("response", answered("https://a.test/500", 500));
  emit("console", message(POLICY));
  emit("console", message(POLICY, { type: "info" }));

  expect(watch.collected().diagnostics).toStrictEqual([
    { kind: "request-failed", url: "https://cdn.test/a.js", reason: "csp" },
    { kind: "request-failed", url: "https://down.test/", reason: "network" },
    { kind: "request-failed", url: "https://odd.test/", reason: "network" },
    { kind: "request-failed", url: "https://a.test/400", reason: "http", status: 400 },
    { kind: "request-failed", url: "https://a.test/500", reason: "http", status: 500 },
    { kind: "request-failed", url: "https://api.test/", reason: "csp" },
  ]);
});

test("[RENDER-13] a page that writes what the browser writes of its policy wrote an error", () => {
  const { watch, emit } = watched();
  emit("console", message(POLICY, { args: [POLICY] }));

  expect(watch.collected().diagnostics).toStrictEqual([{ kind: "script-error", message: POLICY }]);
});

const numbered = (count: number): string[] => Array.from({ length: count }, (_, position) => `error ${position}`);

test.each([
  { count: 19, kept: 19, truncated: false },
  { count: 20, kept: 20, truncated: false },
  { count: 21, kept: 20, truncated: true },
  { count: 22, kept: 20, truncated: true },
])("[RENDER-16] of $count different diagnostics $kept are kept", ({ count, kept, truncated }) => {
  const { watch, emit } = watched();
  [...numbered(count), ...numbered(count)].forEach((text) => {
    emit("console", message(text, { args: [text] }));
  });

  expect(watch.collected()).toStrictEqual({ diagnostics: numbered(kept).map((text) => ({ kind: "script-error", message: text })), diagnosticsTruncated: truncated });
});

test("[RENDER-16] each string is cut to 300 characters, and diagnostics that are then the same are one", () => {
  const { watch, emit } = watched();
  const face = "\u{1F600}";
  emit("console", message(`a${face.repeat(400)}`, { args: [1] }));
  emit("console", message(`a${face.repeat(401)}`, { args: [1] }));
  emit("response", answered(`https://a.test/${"x".repeat(400)}`, 404));
  emit("pageerror", `${"y".repeat(299)}\n\ny`);

  expect(watch.collected().diagnostics).toStrictEqual([
    { kind: "script-error", message: `a${face.repeat(299)}` },
    { kind: "request-failed", url: `https://a.test/${"x".repeat(285)}`, reason: "http", status: 404 },
    { kind: "script-error", message: `${"y".repeat(299)}\n` },
  ]);
});
