import type { ViewPrintParams } from "@agentpages/protocol";
import { beforeEach, expect, test, vi } from "vitest";
import { paint } from "../support/painted.ts";
import { cuts, fills } from "../support/pictures.ts";
import { inside } from "../support/opened-view.ts";
import { sectionIn, type ViewedDeck, viewDeck } from "../support/slides-view.ts";

const SHADOW = "box-shadow:0px 8px 20px rgba(0,0,0,0.5)";
const GLOW = "text-shadow:0px 4px 8px rgba(0,0,0,0.5)";
const FADE = "background:linear-gradient(90deg,rgba(255,0,0,0.5),rgba(255,0,0,0))";
const PICTURE = "opacity(1)";

const opened = async (html: string): Promise<ViewedDeck> => {
  const deck = await viewDeck({ html, files: [{ id: "dusk", mimeType: "image/png", text: "a dusk" }] });
  paint();
  return deck;
};

/** The slide of a file, which is laid out from this html. */
const slideOf = async (html: string, as: ViewPrintParams["as"] = "pdf"): Promise<HTMLElement> => {
  const deck = await opened(html);
  await deck.print({ as });
  return sectionIn(deck, ".sheets");
};

const printed = (html: string, as?: ViewPrintParams["as"]): Promise<HTMLElement> => slideOf(`<section>${html}</section>`, as);

const layersIn = (slide: Element): HTMLElement[] => [...slide.querySelectorAll<HTMLElement>(".behind")];

const layerIn = (slide: Element): HTMLElement => inside(slide, ".behind");

/** What is printed as a picture. */
const picturesIn = (slide: Element): string[] => [...slide.querySelectorAll<HTMLElement>("*")].filter(({ style }) => style.filter === PICTURE).map(({ localName }) => localName);

const changedIn = (slide: Element): unknown[][] => [picturesIn(slide), layersIn(slide)];

const px = (length: string): number => Number(length.replace("px", ""));

/** Where a browser has an element: its border, and the box that it and its layers are placed in. */
const place = (parent: (element: HTMLElement) => Element | null): void => {
  vi.spyOn(HTMLElement.prototype, "clientLeft", "get").mockImplementation(function left(this: HTMLElement) { return px(this.style.borderLeftWidth); });
  vi.spyOn(HTMLElement.prototype, "clientTop", "get").mockImplementation(function top(this: HTMLElement) { return px(this.style.borderTopWidth); });
  vi.spyOn(HTMLElement.prototype, "offsetParent", "get").mockImplementation(function holder(this: HTMLElement) { return parent(this); });
  vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function left(this: HTMLElement) { return this.matches(".behind") ? 3 : 40; });
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function top(this: HTMLElement) { return this.matches(".behind") ? 5 : 70; });
};

beforeEach(() => {
  place(({ parentElement }) => parentElement);
});

test("[DECK-92] a soft shadow of a box is a picture under its words, as large and as round as the box", async () => {
  const slide = await printed(`<div style="width:400px;height:200px;background-color:#ffffff;border:8px solid #000000;border-radius:12px;${SHADOW}"><p>Card</p></div>`);
  const [layer, card] = [layerIn(slide), inside(slide, "div")];

  expect(layer.style).toMatchObject({ width: "400px", height: "200px", borderTopWidth: "8px", borderLeftWidth: "8px", borderTopLeftRadius: "12px", filter: PICTURE, left: "-11px", top: "-13px", backgroundClip: "padding-box" });
  expect(layer.style.boxShadow).toContain("20px");
  expect([layer.parentElement, layer.textContent, layer.getAttribute("aria-hidden")]).toStrictEqual([card, "", "true"]);
  expect([card.style.boxShadow, card.style.isolation, card.style.backgroundColor, picturesIn(slide)]).toStrictEqual(["none", "isolate", "rgb(255, 255, 255)", ["span"]]);
});

test("[DECK-92] a soft shadow that nothing shows through, far from its box, is a picture", async () => {
  expect(picturesIn(await printed(`<div style="box-shadow:12px 16px 20px #000000"><p>Card</p></div>`))).toStrictEqual(["span"]);
});

test("[DECK-92] a layer in a box that nothing is placed in goes by the one around it", async () => {
  place((layer) => layer.closest("section"));
  const { style } = layerIn(await printed(`<div style="${SHADOW}"><p>Card</p></div>`));

  expect([style.left, style.top]).toStrictEqual(["37px", "65px"]);
});

test.each([
  ["a shadow with no blur", `<div style="box-shadow:4px 4px 0px rgba(0,0,0,0.5)"><p>Card</p></div>`],
  ["words with a shadow that has no blur", `<p style="text-shadow:4px 4px 0px rgba(0,0,0,0.5)">Words</p>`],
  ["a gradient of plain colours", `<div style="background:linear-gradient(90deg,#ff0000,#00ff00)"><p>Card</p></div>`],
  ["an empty text that would glow", `<p style="${GLOW}"></p>`],
  ["a drawing of plain colours", `<svg viewBox="0 0 10 10"><rect width="10" height="10" fill="#ff0000"/><text>Words</text></svg>`],
])("[DECK-92] %s stays a drawing", async (_, html) => {
  expect(changedIn(await printed(html))).toStrictEqual([[], []]);
});

test("[DECK-91] in a PNG nothing is moved to a layer", async () => {
  expect(changedIn(await printed(`<div style="${SHADOW};${FADE}"><p style="${GLOW}">Card</p></div>`, "png"))).toStrictEqual([[], []]);
});

test("[DECK-92] what is blurred is a picture already", async () => {
  expect(layersIn(await printed(`<div style="filter:blur(8px);${SHADOW}"><p style="${GLOW}">Card</p></div>`))).toStrictEqual([]);
});

test("[DECK-92] a fill that fades is a picture under what is on it", async () => {
  const slide = await printed(`<div style="border-radius:12px;${FADE}"><p>Card</p></div>`);
  const { style } = layerIn(slide);

  expect(style.backgroundImage).toContain("rgba(255, 0, 0, 0)");
  expect([style.borderTopLeftRadius, style.boxShadow, style.filter, inside(slide, "div").style.backgroundImage]).toStrictEqual(["12px", "", PICTURE, "none"]);
});

test.each([["opacity:0.5"], ["mix-blend-mode:multiply"]])("[DECK-92] any gradient in an element with %s is a picture", async (look) => {
  const slide = await printed(`<div style="${look}"><div style="background:linear-gradient(90deg,#ff0000,#00ff00);background-color:#ffffff"><p>Card</p></div></div>`);

  expect([picturesIn(slide), layerIn(slide).style.backgroundImage.includes("gradient")]).toStrictEqual([["span"], true]);
});

test("[DECK-92] a gradient that fades over one colour is written in the colours that it has", async () => {
  const slide = await printed(`<div style="${FADE};background-color:#ffff00"><p>Card</p></div>`);

  expect(inside(slide, "div").style.backgroundImage.replaceAll(/rgb\(([^)]*)\)/gu, "$1")).toContain("linear-gradient(90deg, 255, 128, 0, 255, 255, 0)");
  expect(layersIn(slide)).toStrictEqual([]);
});

test.each([
  ["two gradients", `${FADE},linear-gradient(0deg,#ff0000,#00ff00);background-color:#ffff00`],
  ["a gradient on a colour that shows what is behind it", `${FADE};background-color:rgba(255,255,0,0.5)`],
])("[DECK-92] %s are a picture", async (_, look) => {
  expect(picturesIn(await printed(`<div style="${look}"><p>Card</p></div>`))).toStrictEqual(["span"]);
});

test("[DECK-92] a soft shadow of words is a picture of the same words under them, with no link of its own", async () => {
  const slide = await printed(`<p style="${GLOW}">See <a href="https://example.com">the <b>report</b></a></p>`);
  const [layer, text] = [layerIn(slide), inside(slide, "p")];
  const lines = inside(text, "span");

  expect(layer.style.cssText).toContain("-webkit-text-fill-color: transparent");
  expect([layer.textContent, layer.getAttribute("aria-hidden"), layer.style.filter, layer.style.textShadow.includes("8px"), layer.querySelector("[href]")]).toStrictEqual(["See the report", "true", PICTURE, true, null]);
  expect(lines.style).toMatchObject({ display: "block", position: "relative", isolation: "isolate", textShadow: "none" });
  expect([text.children.length, lines.firstElementChild, lines.querySelector("a:not(.behind *)")?.getAttribute("href"), lines.textContent]).toStrictEqual([1, layer, "https://example.com", "See the reportSee the report"]);
});

test("[DECK-92] words of a text that alone have a soft shadow keep the place that they have in it", async () => {
  const slide = await printed(`<p>Some <span style="${GLOW};background-color:#ffff00">words</span></p>`);
  const [under, over] = [inside(slide, ".behind > span"), inside(slide, ".behind ~ span")];

  expect(layerIn(slide).textContent).toBe("Some words");
  expect([under.style.textShadow.includes("8px"), under.style.background, over.style.textShadow, over.style.backgroundColor]).toStrictEqual([true, "none", "none", "rgb(255, 255, 0)"]);
});

test("[DECK-92] an item of a list has the shadow of its own words, and the list in it that of its own", async () => {
  const slide = await printed(`<ul><li style="${GLOW}">One<ul><li style="${GLOW}">Inner</li></ul></li></ul>`);

  expect(layersIn(slide).map(({ textContent }) => textContent)).toStrictEqual(["One", "Inner"]);
  expect([...slide.querySelectorAll("li")].map(({ children }) => [...children].map(({ localName }) => localName))).toStrictEqual([["span", "ul"], ["span"]]);
});

test("[DECK-92] the layer of a table is one that a table may have in it", async () => {
  const slide = await printed(`<table style="${SHADOW}"><tr><td style="${FADE}">Cell</td></tr></table>`);

  expect(layersIn(slide).map(({ localName, parentElement }) => [localName, parentElement?.localName])).toStrictEqual([["caption", "table"], ["span", "td"]]);
});

test("[DECK-92] a picture with a soft shadow is a picture as a whole", async () => {
  const slide = await printed(`<img src="file:dusk" alt="" style="${SHADOW}">`);

  expect([picturesIn(slide), layersIn(slide)]).toStrictEqual([["img"], []]);
});

test("[DECK-92] a drawing with a soft shadow has its shadow in a picture under it, so its words stay words", async () => {
  const deck = await opened(`<section><svg viewBox="0 0 100 50" style="width:100px;height:50px;border-radius:8px;${SHADOW}"><text>Diagram</text></svg></section>`);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(3, 5, 100, 50));
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(40, 70, 100, 50));
  await deck.print({ as: "pdf" });
  const slide = sectionIn(deck, ".sheets");
  const [layer, svg] = [layerIn(slide), inside(slide, "svg")];

  expect(picturesIn(slide)).toStrictEqual(["span"]);
  expect(layer.style).toMatchObject({ width: "100px", height: "50px", borderTopLeftRadius: "8px", filter: PICTURE, left: "37px", top: "65px" });
  expect([layer.style.boxShadow.includes("20px"), layer.nextElementSibling, svg.style.boxShadow, svg.style.filter, svg.textContent]).toStrictEqual([true, svg, "none", "", "Diagram"]);
});

const GRADIENT = `<defs><linearGradient id="g"><stop offset="0" stop-color="#ff0000"/></linearGradient></defs>`;

test("[DECK-92] what a gradient fills or draws in a drawing is a picture, and its other shapes are not", async () => {
  const slide = await printed(`<svg viewBox="0 0 10 10">${GRADIENT}<rect width="1" height="1" fill="url(#g)"/><circle r="1" stroke="url(#g)"/><path d="M0 0"/></svg>`);

  expect(picturesIn(slide)).toStrictEqual(["rect", "circle"]);
});

test("[DECK-92] words that a gradient fills are a picture, with words over it that can be selected", async () => {
  const slide = await printed(`<svg viewBox="0 0 10 10">${GRADIENT}<text fill="url(#g)" stroke="#ff0000">Filled</text></svg>`);
  const [picture, words] = [...slide.querySelectorAll<SVGElement>("text")];

  expect(picturesIn(slide)).toStrictEqual(["g"]);
  expect([picture?.parentElement?.localName, picture?.style.fill, picture?.textContent]).toStrictEqual(["g", "", "Filled"]);
  expect([words?.style.fill, words?.style.stroke, words?.textContent]).toStrictEqual(["rgba(0, 0, 0, 0.004)", "none", "Filled"]);
});

test("[DECK-92] a fade over other fills that is behind a whole slide is one JPEG", async () => {
  const deck = await opened(`<section style="${FADE},linear-gradient(0deg,#ff0000,#00ff00);background-color:#ffff00"><p>Words</p></section>`);
  const drawings: string[] = [];
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(1920);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(1080);
  Object.assign(HTMLImageElement.prototype, { decode(this: HTMLImageElement) { drawings.push(decodeURIComponent(this.src)); return Promise.resolve(); } });
  Object.assign(HTMLCanvasElement.prototype, { toDataURL(this: HTMLCanvasElement, ...made: unknown[]) { return `data:${[this.width, this.height, cuts.length, ...made].join(" ")}`; } });
  await deck.print({ as: "pdf" });
  const [slide, drawn] = [sectionIn(deck, ".sheets"), drawings.join("")];

  expect(drawn).toMatch(/^data:image\/svg\+xml,<svg [^>]*width="1920" height="1080"><foreignObject width="1920" height="1080"><div /u);
  expect(drawn).toMatch(/height: 100%;.*rgb\(255, 255, 0\).*rgba\(255, 0, 0, 0\)/u);
  expect(slide.style.background).toContain("data:1920 1080 1 image/jpeg 1");
  expect([cuts, fills, layersIn(slide)]).toStrictEqual([[[0, 0, "2d".length]], [["#ffffff", 0, 0, 1920, 1080]], []]);
});

test("[DECK-92] a fade over the colour of a slide is written in the colours that it has", async () => {
  const slide = await slideOf(`<section style="${FADE}"><p>Words</p></section>`);

  expect(slide.style.backgroundImage.replaceAll(/rgb\(([^)]*)\)/gu, "$1")).toContain("linear-gradient(90deg, 255, 128, 128, 255, 255, 255)");
});
