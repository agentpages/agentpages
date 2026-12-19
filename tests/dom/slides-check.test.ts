import { type LayoutFinding, type PartReport, UI_INITIALIZE } from "@agentpages/protocol";
import { mountSlidesView } from "@agentpages/slides";
import { expect, onTestFinished, test, vi } from "vitest";
import { bench, initialized, STATELESS } from "../support/client.ts";
import { caseDecks, deckOf, group, type LayoutCase, measuredOf, photo, saidOf, words } from "../support/layout-cases.ts";
import { paint } from "../support/painted.ts";
import { inside } from "../support/opened-view.ts";
import { onSlideIn, type ViewedDeck, viewDeck } from "../support/slides-view.ts";
import { inTurn } from "../support/store.ts";

const FILES = [{ id: "dusk", mimeType: "image/png", text: "a dusk" }];

/** A deck whose slides can be looked at. */
const checked = async (html: string, said: Partial<Parameters<typeof viewDeck>[0]> = {}): Promise<ViewedDeck> => {
  const deck = await viewDeck({ html, files: FILES, ...said });
  paint();
  return deck;
};

const reportsOn = async (deck: ViewedDeck, part = "s1"): Promise<PartReport[]> => (await deck.inspect([part]))?.reports ?? [];

const findingsOn = async (deck: ViewedDeck, part?: string): Promise<LayoutFinding[]> => (await reportsOn(deck, part)).flatMap(({ findings }) => findings);

test.each(caseDecks)("[DECK-82] [DECK-83] [DECK-84] [DECK-85] [DECK-86] [DECK-87] [DECK-98] [DECK-107] $about", async ({ cases }) => {
  const deck = await checked(deckOf(cases));
  const found = await inTurn(cases.map((_, at) => `s${at + 1}`), (part) => findingsOn(deck, part));

  expect(cases.map(({ name }, at) => [name, found[at]?.map(({ kind }) => kind)])).toStrictEqual(cases.map(({ name, finds }) => [name, finds]));
});

test.each([...saidOf, ...measuredOf])("[RENDER-33] a finding names the element, where it is and how much is wrong: $finding.kind", async ({ html, finding }) => {
  expect(await findingsOn(await checked(`<section>${html}</section>`))).toStrictEqual([finding]);
});

/** Words of 40 px, each letter of which is 20 px wide and 28 px high. */
const letters = (text: string, [left, top, width = 400]: [left: number, top: number, width?: number]): string => words(text, { at: [left, top, width, 48], look: "font-size:40px" });

const EXACT: LayoutCase[] = [
  { name: "words 1 px past the edge", html: letters("ab", [1881, 100]), finds: ["near_edge"] },
  { name: "words on their side that are twice as long as their size", html: words("abcd", { at: [900, 1010, 400, 48], look: "font-size:40px;transform:rotate(90deg)" }), finds: ["off_canvas"] },
  { name: "a picture that begins where the slide ends", html: photo({ at: [1920, 100, 100, 100] }), finds: ["off_canvas"] },
  { name: "a box 1 px wider than its card", html: group({ at: [100, 100, 300, 100], look: "background-color:#eeeeee" }, `<div style="width:301px;height:50px;background-color:#cccccc"></div>`), finds: [] },
  { name: "a line of words more than a box has that nobody sees", html: letters("abcd", [100, 100, 40]), finds: ["overflow"] },
  { name: "a box that an offset of nothing leaves in its card", html: group({ at: [100, 100, 300, 100], look: "background-color:#eeeeee" }, `<div style="position:relative;left:0px;width:500px;height:50px;background-color:#cccccc"></div>`), finds: ["overflow"] },
  { name: "words that share 4 px of their width", html: letters("a", [100, 100]) + letters("b", [116, 100]), finds: ["touching"] },
  { name: "words that share 4 px of their height", html: letters("a", [100, 100]) + letters("b", [100, 124]), finds: [] },
  { name: "words beside each other on two lines", html: letters("a", [100, 100]) + letters("b", [122, 300]), finds: [] },
  { name: "words beside each other that share half their height", html: letters("a", [100, 100]) + letters("b", [122, 114]), finds: [] },
  { name: "words that share most of the height of the lower", html: words("a", { at: [100, 100, 40, 96], look: "font-size:80px" }) + letters("b", [145, 146]), finds: ["touching"] },
  { name: "words a quarter of their size apart", html: letters("a", [100, 100]) + letters("b", [130, 100]), finds: [] },
  { name: "words that stand out just enough", html: words("Grey", { at: [100, 100, 400, 60], look: "color:#767676" }), finds: [] },
];

test.each(EXACT)("[DECK-82] [DECK-83] [DECK-84] [DECK-85] [DECK-98] [DECK-107] to the px: $name", async ({ html, finds }) => {
  expect((await findingsOn(await checked(`<section>${html}</section>`))).map(({ kind }) => kind)).toStrictEqual(finds);
});

/** Pictures come as a browser has them once they are decoded: loaded, at their size. */
const decodedPictures = (): void => {
  vi.spyOn(HTMLImageElement.prototype, "decode").mockImplementation(function decoded(this: HTMLImageElement) {
    this.dispatchEvent(new Event("load"));
    return Promise.resolve();
  });
};

test("[DECK-82] a picture is late until it comes, and then drawn: past the edge without words or a box, it is off the slide", async () => {
  const deck = await checked(`<section>${photo({ at: [1920, 100, 100, 100] }, "")}</section>`);
  const before = onSlideIn(deck, "img").dataset.picture;
  decodedPictures();

  expect([before, (await findingsOn(deck)).map(({ kind }) => kind)]).toStrictEqual(["late", ["off_canvas"]]);
});

test("[DECK-98] the gap of words that touch is the least between them", async () => {
  const html = words(`a<span style="font-size:36px">b</span>`, { at: [100, 100, 400, 48], look: "font-size:40px" }) + letters("c", [125, 100]);

  expect(await findingsOn(await checked(`<section>${html}</section>`))).toMatchObject([{ kind: "touching", gap: 5 }]);
});

test("[DECK-85] what is behind the slide is not behind its words", async () => {
  document.body.style.backgroundColor = "#111111";
  onTestFinished(() => { document.body.removeAttribute("style"); });

  expect(await findingsOn(await checked(`<section style="background-color:rgba(255,255,255,0.2)">${letters("Words", [100, 100])}</section>`))).toStrictEqual([]);
});

test.each([
  { color: "#000000", behind: "#3c3c3c", ratio: 1.9 },
  { color: "#0a0a0a", behind: "#5a5a5a", ratio: 2.8 },
  { color: "#0b0b0b", behind: "#3c404b", ratio: 1.8 },
])("[DECK-85] $color on $behind has the ratio that WCAG gives it", async ({ color, behind, ratio }) => {
  const html = words("Dark", { at: [100, 100, 400, 60], look: `color:${color};background-color:${behind}` });

  expect(await findingsOn(await checked(`<section>${html}</section>`))).toMatchObject([{ kind: "contrast", ratio, color, behind }]);
});

const TWO = "<section><p>One</p></section><section><p>Two</p></section>";

test("[VIEW-14] a view reports on the parts that are there in the order asked for, and shows the last of them alone", async () => {
  const deck = await checked(TWO);
  const hidden = inside(deck.element, ".inspected").hidden;
  const inspection = await deck.inspect(["s2", "gone", "s1"]);
  const shown = inside(deck.element, ".inspected");

  expect(inspection).toMatchObject({ parts: ["s1", "s2"], reports: [{ part: "s2" }, { part: "s1" }] });
  expect([hidden, shown.hidden, shown.children.length]).toStrictEqual([true, false, 1]);
  expect(shown.querySelector(".slide")?.shadowRoot?.textContent).toContain("One");
});

test("[VIEW-14] a view names the first 100 parts of many", async () => {
  const deck = await checked("<section></section>", { outline: Array.from({ length: 101 }, (_, at) => ({ id: `s${at + 1}`, kind: "slide" })) });
  const inspection = await deck.inspect([]);

  expect([inspection?.parts.length, inspection?.parts.at(-1), inspection?.reports]).toStrictEqual([100, "s100", []]);
});

test("[VIEW-14] a view that has no deck yet reports once it has one", async () => {
  const deck = await checked(TWO, { leaves: ["agentpages/state/list"] });
  const looking = deck.inspect(["s2"]);
  deck.answer();
  await deck.pass();

  expect(await looking).toMatchObject({ parts: ["s1", "s2"], reports: [{ part: "s2" }] });
});

test("[VIEW-14] a view looks at a slide once its pictures can be drawn or cannot be had, with nothing that plays", async () => {
  const deck = await checked(`<section><img src="file:dusk" alt=""><img src="file:dusk" alt=""><video src="file:dusk"></video></section>`, { leaves: ["agentpages/files/get"] });
  const decoding: { address: string; resolve: () => void; reject: (error: Error) => void }[] = [];
  Object.assign(HTMLImageElement.prototype, {
    decode(this: HTMLImageElement) {
      return new Promise<void>((resolve, reject) => {
        decoding.push({ address: this.src, resolve, reject });
      });
    },
  });
  const reports: PartReport[][] = [];
  const looking = reportsOn(deck).then((report) => reports.push(report));
  await deck.pass();
  deck.answer();
  await deck.pass();
  const before = reports.length;
  decoding[0]?.resolve();
  await deck.pass();
  const between = reports.length;
  decoding[1]?.reject(new Error("There is no such picture."));
  await looking;
  const video = inside(deck.element, ".inspected .slide").shadowRoot?.querySelector("video");

  expect(decoding.map(({ address }) => address)).toStrictEqual(["blob:1", "blob:1"]);
  expect([before, between, reports.length, video?.controls]).toStrictEqual([0, 0, 1, false]);
});

test("[VIEW-14] a view that cannot show a deck has no parts", async () => {
  const { host, ports } = bench();
  const mounting = mountSlidesView(document.createElement("div"), ports);
  await host.answer(UI_INITIALIZE, initialized(STATELESS));
  await mounting;

  expect(await host.ask("agentpages/view/inspect", { parts: ["s1"] })).toMatchObject({ result: { seq: 0, parts: [], reports: [] } });
});

test("[VIEW-14] a view looks at a slide as it is now", async () => {
  const deck = await checked(`<section><div style="position:absolute;left:1500px;top:0;width:100px;height:100px;background-color:#eeeeee"></div></section>`);
  const before = await findingsOn(deck);
  await deck.edit({ op: "set", root: "deck", set: { size: "4:3" } });

  expect([before, await findingsOn(deck)].map((found) => found.map(({ kind }) => kind))).toStrictEqual([[], ["off_canvas"]]);
});

test("[VIEW-14] a view looks at every slide as the commit left it that it names, whatever changes while it looks", async () => {
  const deck = await checked(`<section><img src="file:dusk" alt=""></section><section><p style="position:absolute;left:1900px;top:0px;width:400px;height:60px;font-size:40px">Words</p></section>`, { leaves: ["agentpages/files/get"] });
  const before = await deck.inspect([]);
  const looking = deck.inspect(["s1", "s2"]);
  await deck.pass();
  await deck.edit({ op: "set", root: "deck", set: { size: "4:3" } });
  await deck.commit({ op: "delete", collection: "slides", id: "s2" });
  await deck.pass();
  deck.answer();
  const inspection = await looking;

  expect(inspection).toMatchObject({ seq: before?.seq, reports: [{ part: "s1" }, { part: "s2", findings: [{ kind: "off_canvas" }] }] });
  expect((await deck.inspect(["s2"]))?.seq).toBe(Number(before?.seq) + 2);
});

test.each([20, 21])("[RENDER-33] of %i findings on a slide at most 20 are reported, and the report says whether there were more", async (count) => {
  const deck = await checked(`<section>${`<p style="position:absolute;left:0px;top:2000px;width:100px;height:40px">&nbsp;</p>`.repeat(count)}</section>`);

  expect((await reportsOn(deck)).map(({ findings, truncated }) => [findings.length, truncated])).toStrictEqual([[20, count > 20]]);
});
