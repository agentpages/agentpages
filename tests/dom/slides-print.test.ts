import { MAX_LOSS_LENGTH, type Printout, type ViewPrintParams } from "@agentpages/protocol";
import { beforeEach, expect, test, vi } from "vitest";
import { inside } from "../support/opened-view.ts";
import { paint } from "../support/painted.ts";
import { cuts, showPictures } from "../support/pictures.ts";
import { askWithoutDeck, type ViewedDeck, viewDeck, type Viewing } from "../support/slides-view.ts";

const DUSK = { id: "dusk", mimeType: "image/png", text: "a dusk" };
const FILM = { id: "arches", mimeType: "video/webm", text: "a film" };

const THREE = `<section><p>One</p><aside><p>First <b>note</b></p><p>Second</p></aside></section><section><p>Two</p></section><section><p>Three</p></section>`;

const SKIPPING: Viewing["outline"] = [{ id: "s1", kind: "slide" }, { id: "s2", kind: "slide", set: { skipped: true } }, { id: "s3", kind: "slide" }];

const PAGE_ID = "3f2b8c1e-0d4a-4b7e-9c55-1a2b3c4d5e6f";

const deckWith = async (html: string, said: Viewing = {}): Promise<ViewedDeck> => {
  const deck = await viewDeck({ html, files: [DUSK, FILM], ...said });
  paint();
  return deck;
};

const PDF: ViewPrintParams = { as: "pdf" };

const printOf = async (deck: ViewedDeck, asked: ViewPrintParams = PDF): Promise<Printout> => {
  const printout = await deck.print(asked);
  if (printout === undefined) throw new Error("The deck was not laid out.");
  return printout;
};

/** What is on the sheets, in order. */
const sheetsIn = ({ element }: ViewedDeck): string[] =>
  [...element.querySelectorAll(".sheets > :is(div, aside)")].map((sheet) => sheet.querySelector(".slide")?.shadowRoot?.querySelector("section")?.textContent ?? sheet.innerHTML);

const drawnIn = ({ shadowRoot }: HTMLElement): Element[] => [...(shadowRoot?.children ?? [])];

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(0);
  Object.defineProperty(HTMLMediaElement.prototype, "error", { configurable: true, value: null });
});

test("[VIEW-21] [DECK-91] a deck is laid out as a show has it, each slide on a sheet with its id", async () => {
  const deck = await deckWith(THREE, { outline: SKIPPING });
  const hidden = inside(deck.element, ".sheets").hidden;
  const printout = await printOf(deck);

  expect([hidden, inside(deck.element, ".sheets").hidden]).toStrictEqual([true, false]);
  expect(printout).toStrictEqual({ seq: 1, parts: ["s1", "s2", "s3"], sheets: ["s1", "s3"], sheet: { width: 1920, height: 1080 }, losses: ["Left out, as in a show: slide 2 (s2).", "Notes are left out: slide 1 (s1)."] });
  expect(sheetsIn(deck)).toStrictEqual(["One", "Three"]);
  expect([...deck.element.querySelectorAll(".sheet")].map(({ id }) => id)).toStrictEqual(["s1", "s3"]);
  expect(inside(deck.element, ".sheets style").textContent).toBe("@page { size: 1920px 1080px; margin: 0; }");
});

test("[DECK-91] a slide that is named is laid out alone, skipped or not, in place of what was laid out before", async () => {
  const deck = await deckWith(THREE, { outline: SKIPPING, set: { size: "4:3" } });
  await printOf(deck);
  const printout = await printOf(deck, { as: "png", part: "s2" });

  expect(printout).toMatchObject({ sheets: ["s2"], sheet: { width: 1440, height: 1080 }, losses: [] });
  expect(sheetsIn(deck)).toStrictEqual(["Two"]);
  expect(await printOf(deck, { as: "png", part: "s9" })).toMatchObject({ parts: ["s1", "s2", "s3"], sheets: [], losses: [] });
});

test("[DECK-92] every sheet can be led to", async () => {
  const deck = await deckWith(THREE);
  await printOf(deck);

  expect(inside(deck.element, ".sheets nav").outerHTML).toBe('<nav aria-hidden="true"><a href="#s1"></a><a href="#s2"></a><a href="#s3"></a></nav>');
});

test("[DECK-92] a slide is as large as its sheet, and has its styles in a drawing too, which a copy of the page keeps", async () => {
  const deck = await deckWith("<section><p>One</p></section>");
  await printOf(deck);
  const slide = inside(deck.element, ".sheet .slide");
  const [style, , drawing] = drawnIn(slide);

  expect(slide.style.getPropertyValue("--scale")).toBe("1");
  expect(style?.textContent).toContain(".missing");
  expect(drawing?.outerHTML).toMatch(/^<svg width="0" height="0"><style>[^<]*<\/style><\/svg>$/u);
  expect(drawing?.textContent).toBe(style?.textContent);
});

test("[VIEW-21] a view that lays its page out names the first 100 parts of many, and misses nothing of a slide that nobody wrote", async () => {
  const deck = await deckWith("<section></section>", { outline: Array.from({ length: 101 }, (_, at) => ({ id: `s${at + 1}`, kind: "slide" })) });
  const { parts, losses } = await printOf(deck, { as: "png", part: "s2" });

  expect([parts.length, parts.at(-1), losses]).toStrictEqual([100, "s100", []]);
});

test("[DECK-93] the notes of a slide follow it when they are asked for", async () => {
  const deck = await deckWith(THREE);
  const { sheets, losses } = await printOf(deck, { as: "pdf", notes: true });

  expect([sheets, losses]).toStrictEqual([["s1", "s2", "s3"], []]);
  expect(sheetsIn(deck)).toStrictEqual(["One", "<h2>Notes to slide 1</h2><p>First <b>note</b></p><p>Second</p>", "Two", "Three"]);
});

const ALL = `<section transition="push"><video src="file:arches"></video><frame page="${PAGE_ID}"></frame><p enter="fade">A <a href="https://example.com">link</a></p></section>
<section><div><p step="2">Later</p></div><ul><li><a href="#s1">Back</a></li><li>On</li></ul></section>
<section transition="none"><table><tr><td><a href="#s1">Back</a></td><td>On</td></tr></table><aside>Hello</aside></section>
<section><p>Nothing</p><ul><li>Nor here</li></ul><img src="file:dusk" alt=""><svg viewBox="0 0 1 1"><rect width="1" height="1"/></svg></section>`;

const ON_ALL = ["Videos are still pictures without sound: slide 1 (s1).", "Another page in a slide is only named: slide 1 (s1).", "What comes step by step is there at once: slides 1 (s1), 2 (s2).", "Transitions are left out: slide 1 (s1)."];

test("[DECK-95] what a file does not show is said, with the slides that have it", async () => {
  vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(4);
  const deck = await deckWith(ALL);

  expect((await printOf(deck)).losses).toStrictEqual(["Notes are left out: slide 3 (s3).", ...ON_ALL]);
  expect((await printOf(deck, { as: "png" })).losses).toStrictEqual(["Notes are left out: slide 3 (s3).", ...ON_ALL, "Links do not open in a picture: slides 1 (s1), 2 (s2), 3 (s3)."]);
});

test.each([[20, ""], [21, " and 1 more"]])("[DECK-95] of %i slides with the same loss the first 20 are named", async (count, others) => {
  const deck = await deckWith("<section></section>", { outline: Array.from({ length: count }, (_, at) => ({ id: `s${at + 1}`, kind: "slide", set: { skipped: true } })) });
  const named = Array.from({ length: 20 }, (_, at) => `${at + 1} (s${at + 1})`).join(", ");

  expect((await printOf(deck)).losses).toStrictEqual([`Left out, as in a show: slides ${named}${others}.`]);
});

test("[DECK-95] a loss with long slide ids stops naming slides so that it stays within the limit", async () => {
  const ids = Array.from({ length: 8 }, (_, at) => `s${at + 1}${"a".repeat(126)}`);
  const deck = await deckWith("<section></section>", { outline: ids.map((id) => ({ id, kind: "slide", set: { skipped: true } })) });
  const [loss] = (await printOf(deck)).losses;
  const named = ids.slice(0, 7).map((id, at) => `${at + 1} (${id})`).join(", ");

  expect(loss).toBe(`Left out, as in a show: slides ${named} and 1 more.`);
  expect(loss?.length).toBeLessThanOrEqual(MAX_LOSS_LENGTH);
});

const picturesIn = ({ element }: ViewedDeck, name: string): (string | null | undefined)[] => [...element.querySelectorAll(".sheet .slide")].map((slide) => slide.shadowRoot?.querySelector("img, video")?.getAttribute(name));

test("[DECK-92] a picture is in the sheet itself, so that it is there in a copy of the page", async () => {
  const deck = await deckWith(`<section><img src="file:dusk" alt=""></section>`);
  await printOf(deck);

  expect(picturesIn(deck, "src")).toStrictEqual([`data:image/png;base64,${Buffer.from("a dusk").toString("base64")}`]);
});

test("[DECK-94] a video is its poster, its first picture once that is there, or nothing when it cannot be played", async () => {
  const deck = await deckWith(`<section><video src="file:arches" poster="file:dusk"></video></section><section><video src="file:arches"></video></section><section><video src="file:arches"></video></section>`);
  const printing = printOf(deck);
  const videoOn = (id: string): HTMLVideoElement | null | undefined => deck.element.querySelector(`#${id} .slide`)?.shadowRoot?.querySelector("video");
  await vi.waitFor(() => { expect(videoOn("s2")?.preload).toBe("auto"); });
  videoOn("s2")?.dispatchEvent(new Event("loadeddata"));
  await vi.waitFor(() => { expect(videoOn("s3")?.preload).toBe("auto"); });
  videoOn("s3")?.dispatchEvent(new Event("error"));
  await printing;

  expect(picturesIn(deck, "poster")).toStrictEqual([`data:image/png;base64,${Buffer.from("a dusk").toString("base64")}`, expect.stringMatching(/^data:cut/u), null]);
});

const FILMED = `<section><video src="file:arches"></video></section>`;

test("[DECK-94] a video that has loaded already is its first picture at its full size", async () => {
  const deck = await deckWith(FILMED);
  vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(2);
  vi.spyOn(HTMLVideoElement.prototype, "videoWidth", "get").mockReturnValue(640);
  vi.spyOn(HTMLVideoElement.prototype, "videoHeight", "get").mockReturnValue(360);
  Object.assign(HTMLCanvasElement.prototype, { toDataURL(this: HTMLCanvasElement) { return `data:${this.width}x${this.height}`; } });
  await printOf(deck);

  expect([picturesIn(deck, "poster"), cuts]).toStrictEqual([["data:640x360"], [[0, 0, "2d".length]]]);
});

test("[DECK-94] a video that failed already holds nothing up, and one whose picture cannot be drawn fails", async () => {
  Object.defineProperty(HTMLMediaElement.prototype, "error", { configurable: true, value: new Error("It cannot be played.") });
  const deck = await deckWith(FILMED);
  await printOf(deck);
  const failed = picturesIn(deck, "poster");
  Object.defineProperty(HTMLMediaElement.prototype, "error", { configurable: true, value: null });
  vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(2);
  showPictures({ canDraw: false });

  await expect(deck.print(PDF)).rejects.toThrow("The browser cannot draw on a canvas.");
  expect([failed, picturesIn(deck, "poster")]).toStrictEqual([[null], [null]]);
});

test("[DECK-94] a video whose file is not there holds nothing up", async () => {
  const deck = await deckWith(`<section><video src="file:arches"></video></section>`, { files: [] });
  await printOf(deck);

  expect(picturesIn(deck, "poster")).toStrictEqual([null]);
});

test("[VIEW-21] a view that cannot show a deck lays out nothing", async () => {
  const { result } = await askWithoutDeck("agentpages/view/print", { as: "pdf" });

  expect(result).toStrictEqual({ seq: 0, parts: [], sheets: [], sheet: { width: 1, height: 1 }, losses: [] });
});
