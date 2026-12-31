import type { ListItem, SlideElement, SlideWords, Style } from "@agentpages/deck";
import { beforeEach, expect, test } from "vitest";
import { all, attr, one } from "../support/pptx-xml.ts";
import { label, lengths, measuredWords, rectangles, render, setup, style, textMetrics } from "../support/pptx-layout.ts";

beforeEach(setup);

const exported = async (words: SlideWords[], look: Style = {}) => {
  const { page, zip, losses } = await render([{ ...label, style: { ...style, ...look } }], new Map([["label", { words }]]));
  return { page, zip, losses, runs: all(page, "rPr") };
};

/** The words of a text, each with its own look. */
const looking = (...looks: Style[]): SlideWords[] => looks.map((look, at) => ({ text: String(at), look: { ...style, ...look } }));

/** Puts each text where it says, as `left right top bottom`. */
const placed = (places: Record<string, string>): void => {
  measuredWords((range) => {
    const [left = 0, right = 0, top = 0, bottom = 0] = String(places[range.toString()]).split(" ").map(Number);
    return rectangles(new DOMRect(50 + left, 70 + top, right - left, bottom - top));
  });
};

const insetsOf = (page: Document): number[] => lengths(one(page, "bodyPr"), ["lIns", "tIns", "rIns", "bIns"]);

test.each([
  ["left", "ltr", "l"], ["center", "ltr", "ctr"], ["right", "ltr", "r"], ["justify", "ltr", "just"], ["start", "ltr", "l"], ["end", "ltr", "r"], ["start", "rtl", "r"], ["end", "rtl", "l"], ["left", "rtl", "l"],
] as const)("[SLIDE-44] words at the %s of text that runs %s are aligned %s", async (...[align, dir, algn]) => {
  const { page } = await render([{ ...label, attributes: { dir }, style: { ...style, "text-align": align } }], new Map([["label", { words: [{ text: "Words" }] }]]));

  expect(attr(one(page, "pPr"), "algn")).toBe(algn);
});

test("[SLIDE-44] words keep their slant, lines, script and link, and those without have none", async () => {
  const { runs, zip } = await exported([
    { text: "plain" }, { text: "slant", look: { "font-style": "italic" } }, { text: "under", look: { "text-decoration": "underline" } }, { text: "through", look: { "text-decoration": "line-through" } },
    { text: "both", strike: true, underline: true }, { text: "up", script: "super" }, { text: "down", script: "sub" }, { text: "link", href: "https://example.com/a" }, { text: "code", code: true, strike: true, underline: true },
  ]);
  const said = (name: string) => runs.map((run) => run.getAttribute(name));

  expect(said("i")).toStrictEqual(["false", "true", "false", "false", "false", "false", "false", "false", "false"]);
  expect(said("u")).toStrictEqual(["none", "none", "sng", "none", "sng", "none", "none", "sng", "sng"]);
  expect(said("strike")).toStrictEqual(["noStrike", "noStrike", "noStrike", "sngStrike", "sngStrike", "noStrike", "noStrike", "noStrike", "sngStrike"]);
  expect(said("baseline")).toStrictEqual([null, null, null, null, null, "30000", "-25000", null, null]);
  expect(runs.map((run) => all(run, "hlinkClick").length)).toStrictEqual([0, 0, 0, 0, 0, 0, 0, 1, 0]);
  expect(await zip.file("ppt/slides/_rels/slide1.xml.rels")?.async("string")).toContain("https://example.com/a");
});

test("[SLIDE-44] paragraph text decorations carry onto nested runs without leaking to siblings", async () => {
  const under = await exported([{ text: "plain " }, { text: "bold", bold: true }], { "text-decoration": "underline" });
  const through = await exported([{ text: "plain " }, { text: "bold", bold: true }], { "text-decoration": "line-through" });
  const inline = await exported([{ text: "marked", look: { "text-decoration": "underline" } }, { text: "plain" }]);

  expect(under.runs.map((run) => [attr(run, "u"), attr(run, "b")])).toStrictEqual([["sng", "false"], ["sng", "true"]]);
  expect(through.runs.map((run) => [attr(run, "strike"), attr(run, "b")])).toStrictEqual([["sngStrike", "false"], ["sngStrike", "true"]]);
  expect(inline.runs.map((run) => attr(run, "u"))).toStrictEqual(["sng", "none"]);
});

test("[SLIDE-44] words are bold from a weight of 600, and a weight that PowerPoint lacks is a loss", async () => {
  const { runs, losses } = await exported(looking(...["400", "500", "600", "700", "900"].map((weight) => ({ "font-weight": weight }))));

  expect(runs.map((run) => attr(run, "b"))).toStrictEqual(["false", "false", "true", "true", "true"]);
  expect(losses).toStrictEqual(["font-weight 500", "font-weight 600", "font-weight 900"]);
});

test("[SLIDE-44] only Avenir Next has a face of its own for the weight 600", async () => {
  const { runs } = await exported(looking(
    { "font-family": "Avenir Next", "font-weight": "600" }, { "font-family": '"Avenir Next", serif', "font-weight": "600" }, { "font-family": "Avenir Next", "font-weight": "700" },
    { "font-family": '"Avenir Next Condensed"', "font-weight": "600" }, { "font-family": '"My Avenir Next"', "font-weight": "600" },
  ));

  expect(runs.map((run) => attr(one(run, "latin"), "typeface"))).toStrictEqual(["Avenir Next Demi Bold", "Avenir Next Demi Bold", "Avenir Next", "Avenir Next Condensed", "My Avenir Next"]);
  expect(runs.map((run) => attr(run, "b"))).toStrictEqual(["false", "false", "true", "true", "true"]);
});

test("[SLIDE-44] words have the case that they are shown in", async () => {
  const text = "d’été it's 2nd Über-alles";
  const pages = await Promise.all(["none", "uppercase", "lowercase", "capitalize"].map((way) => exported([{ text }], { "text-transform": way })));

  expect(pages.map(({ page }) => one(page, "t").textContent)).toStrictEqual([text, "D’ÉTÉ IT'S 2ND ÜBER-ALLES", "d’été it's 2nd über-alles", "D’été It's 2nd Über-Alles"]);
});

test("[SLIDE-44] capitalize keeps word boundaries across inline runs", async () => {
  const { page } = await exported([{ text: "tre" }, { text: "es", bold: true }, { text: " and " }, { text: "more", bold: true }], { "text-transform": "capitalize" });

  expect(all(page, "t").map((node) => node.textContent)).toStrictEqual(["Tre", "es", " And ", "More"]);
});

test("[SLIDE-44] letters have the space between them that they are shown with, and none when they say normal", async () => {
  const { runs } = await exported(looking({}, { "letter-spacing": "2px" }, { "letter-spacing": "-1px" }));

  expect(runs.map((run) => attr(run, "spc"))).toStrictEqual(["0", "150", "-75"]);
});

/** Two words of 20px, with a gap of this many px, and the texts and spaces of the runs that they become. */
const apart = async (gap: string, text = "One") => {
  const { page, runs } = await exported([{ text, look: { ...style, "margin-right": gap } }, { text: "Two", look: style }]);
  return all(page, "t").map((node, at) => `${node.textContent} ${attr(runs[at] ?? node, "spc")}`);
};

test("[SLIDE-44] a gap as wide as a space is one, and any other is room after the last letter", async () => {
  expect(await apart("0px")).toStrictEqual(["One 0", "Two 0"]);
  expect(await apart("3.9px")).toStrictEqual(["On 0", "e 293", "Two 0"]);
  expect(await apart("4px")).toStrictEqual(["One 0", " Two 0"]);
  expect(await apart("9px")).toStrictEqual(["One 0", " Two 0"]);
  expect(await apart("9.1px")).toStrictEqual(["On 0", "e 683", "Two 0"]);
  expect(await apart("12px", "O")).toStrictEqual(["O 900", "Two 0"]);
  expect(await apart("12px", "Oé")).toStrictEqual(["O 0", "é 900", "Two 0"]);
  expect(await apart("auto")).toStrictEqual(["One 0", "Two 0"]);
});

test("[SLIDE-44] room after a letter adds to the space that the letters have", async () => {
  const { runs } = await exported([{ text: "One", look: { ...style, "letter-spacing": "2px", "margin-right": "12px" } }, { text: "Two", look: style }]);

  expect(runs.map((run) => attr(run, "spc"))).toStrictEqual(["150", "1050", "0"]);
});

test("[SLIDE-44] the gap between two words is all the margin and padding that is between them", async () => {
  const first = { text: "One", look: { ...style, "margin-right": "1px", "padding-right": "2px" } };
  const { runs } = await exported([first, { text: "Two", look: { ...style, "margin-left": "20px", "padding-left": "30px" } }]);

  expect(runs.map((run) => attr(run, "spc"))).toStrictEqual(["0", "3975", "0"]);
});

test("[SLIDE-44] there is no gap before the first words, and none on either side of a break", async () => {
  const far = { ...style, "margin-left": "20px", "margin-right": "20px" };
  const first = await exported([{ text: "One", look: far }, { text: "\nTwo", look: far }]);
  const second = await exported([{ text: "One\n" }, { text: "Two", look: far }]);

  expect([first, second].map(({ runs }) => runs.map((run) => attr(run, "spc")))).toStrictEqual([["0", "0"], ["0", "0"]]);
  expect([first, second].map(({ page }) => all(page, "br").length)).toStrictEqual([1, 1]);
});

/** The runs of two words of these sizes, 12px apart. */
const sized = async (first: string, second: string) => {
  const { page } = await exported([{ text: "One", look: { ...style, "font-size": first, "margin-right": "12px" } }, { text: "Two", look: { ...style, "font-size": second } }]);
  return all(page, "t").map((node) => node.textContent);
};

test("[SLIDE-44] the size of the larger of two words says how wide a space is", async () => {
    expect(await sized("20px", "40px")).toStrictEqual(["One", " Two"]);
  expect(await sized("40px", "20px")).toStrictEqual(["One", " Two"]);
  expect(await sized("20px", "20px")).toStrictEqual(["On", "e", "Two"]);
});

test("[SLIDE-44] words that stay on a line are not wrapped, and their box keeps its size", async () => {
  textMetrics(new DOMRect(150, 276, 140, 20));
  const pages = await Promise.all(["normal", "nowrap", "pre", "pre-wrap"].map((space) => exported([{ text: "One" }], { "white-space": space, "text-align": "left" })));

  expect(pages.map(({ page }) => attr(one(page, "bodyPr"), "wrap"))).toStrictEqual(["square", "none", "none", "square"]);
  expect(pages.map(({ page }) => lengths(one(page, "ext"), ["cx"])[0])).toStrictEqual([244.8, 240, 240, 244.8]);
});

test("[SLIDE-44] words without a place keep the paddings and borders of their box around them", async () => {
  const look = { "padding-left": "3px", "padding-top": "4px", "padding-right": "5px", "padding-bottom": "6px", "border-left": "10px solid #006655", "border-top": "20px solid #006655", "border-right": "30px solid #006655", "border-bottom": "40px solid #006655" };
  const { page } = await exported([{ text: "One" }], look);

  expect(insetsOf(page)).toStrictEqual([13, 24, 35, 46]);
});

test.each([
  ["left", [50, 4, 5, 6]], ["right", [3, 4, 90, 6]], ["center", [3, 4, 43, 6]], ["justify", [50, 4, 5, 6]],
])("[SLIDE-44] words at the %s begin where their first line does", async (align, insets) => {
  placed({ One: "150 250 210 230" });
  const { page } = await exported([{ text: "One" }], { "text-align": align, "padding-left": "3px", "padding-right": "5px", "padding-bottom": "6px" });

  expect(insetsOf(page)).toStrictEqual(insets);
});

test("[SLIDE-44] words in the middle that stand further right have that much more before them", async () => {
  placed({ One: "230 330 210 230" });
  const { page } = await exported([{ text: "One" }], { "text-align": "center", "padding-left": "3px", "padding-right": "5px" });

  expect(insetsOf(page)).toStrictEqual([125, 4, 5, 0]);
});

test("[SLIDE-44] a first line holds all words that stand beside each other, and ends where the next begins", async () => {
  const align = { "text-align": "right" };
  const right = async (places: Record<string, string>) => {
    placed(places);
    const { page } = await exported([{ text: "One", look: style }, { text: "Two", look: style }], align);
    return [insetsOf(page)[2], ...lengths(one(page, "ext"), ["cx"])];
  };

  expect(await right({ One: "150 180 206 226", Two: "180 250 211 221" })).toStrictEqual([90, 244.8]);
  expect(await right({ One: "150 180 206 226", Two: "180 250 215 235" })).toStrictEqual([90, 244.8]);
  expect(await right({ One: "150 180 206 226", Two: "180 250 216 236" })).toStrictEqual([160, 240]);
  expect(await right({ One: "150 180 206 226", Two: "180 250 196 216" })).toStrictEqual([160, 240]);
  expect(await right({ One: "150 180 206 226", Two: "180 250 206 246" })).toStrictEqual([90, 244.8]);
  expect(await right({ One: "150 180 206 246", Two: "180 250 206 226" })).toStrictEqual([90, 244.8]);
});

test("[SLIDE-44] words that take no room have no part in the first line", async () => {
  placed({ Two: "150 250 210 230" });
  const hidden = await exported([{ text: "One" }, { text: "Two", look: style }]);
  textMetrics(new DOMRect(60, 100, 0, 20), new DOMRect(150, 280, 140, 20));
  const leading = await exported([{ text: "One" }]);

  expect([hidden, leading].map(({ page }) => insetsOf(page))).toStrictEqual([[50, 4, 0, 0], [0, 4, 0, 0]]);
  expect([hidden, leading].map(({ page }) => lengths(one(page, "ext"), ["cx"])[0])).toStrictEqual([244.8, 244.8]);
});

test("[SLIDE-44] words after a break are on another line, however near that is", async () => {
  placed({ One: "150 180 206 226", Two: "120 250 210 230" });
  const { page, losses } = await exported([{ text: "One\nTwo" }]);

  expect(losses).toStrictEqual([]);
  expect(insetsOf(page)).toStrictEqual([50, 0, 0, 0]);
  expect(lengths(one(page, "ext"), ["cx"])).toStrictEqual([240]);
});

test("[SLIDE-44] lines that say no height have that of their tallest words", async () => {
  placed({ One: "150 180 206 226", Two: "180 250 200 230" });
  const words = [{ text: "One", look: { ...style, "line-height": "normal" } }, { text: "Two", look: { ...style, "line-height": "normal" } }];
  const tall = await exported(words, { "line-height": "normal", "text-align": "left" });
  textMetrics();
  const unknown = await exported(words, { "line-height": "normal" });

  expect(attr(one(tall.page, "spcPts"), "val")).toBe("2250");
  expect(insetsOf(tall.page)).toStrictEqual([50, 0, 0, 0]);
  expect(all(unknown.page, "lnSpc")).toHaveLength(0);
});

const item = (text: string, more: Partial<ListItem> = {}): ListItem => ({ ordered: false, depth: 0, look: style, words: [{ text }], ...more });
const list: SlideElement = { ...label, attributes: { tag: "ul" }, style: { ...style, "text-align": "left" } };

test("[SLIDE-44] each item keeps its sign, its depth and how far it is in from the first", async () => {
  const items = [item("a"), item("b", { depth: 1, ordered: true, look: { ...style, left: "28px" } }), item("c", { depth: 2, look: { ...style, left: "40px" } }), item("d")];
  const { page } = await render([list], new Map([["label", { items }]]));
  const signs = all(page, "pPr");

  expect(all(page, "t").map((node) => node.textContent)).toStrictEqual(["a", "b", "c", "d"]);
  expect(signs.map((sign) => attr(sign, "lvl"))).toStrictEqual(["0", "1", "2", "0"]);
  expect(signs.map((sign) => sign.lastElementChild?.localName)).toStrictEqual(["buChar", "buAutoNum", "buChar", "buChar"]);
  expect(signs.map((sign) => lengths(sign, ["marL"])[0])).toStrictEqual([0, 28, 68, 0]);
});

test("[SLIDE-44] a list of one item on one line has room to grow, and one of more has not", async () => {
  textMetrics(new DOMRect(160, 285, 50, 20));
  const widths = await Promise.all([[item("a")], [item("a"), item("b")]].map(async (items) => lengths(one((await render([list], new Map([["label", { items }]]))).page, "ext"), ["cx"])));

  expect(widths).toStrictEqual([[244.8], [240]]);
});

test("[SLIDE-44] a list without items is a box without words", async () => {
  const { page, notices } = await render([list], new Map([["label", { items: [] }]]));

  expect(notices).toStrictEqual([]);
  expect(all(page, "sp")).toHaveLength(1);
  expect(all(page, "txBody")).toHaveLength(1);
  expect(all(page, "pPr")).toHaveLength(0);
});

const SIZE_LOSS = "Font size adjusted to PowerPoint limits";
const SPACING_LOSS = "Letter spacing adjusted to PowerPoint limits";
const LEADING_LOSS = "Line height adjusted to PowerPoint limits";

test.each([
  { look: { "font-size": "0px" }, target: "rPr", key: "sz", expected: "100", losses: [SIZE_LOSS] },
  { look: { "font-size": "1px" }, target: "rPr", key: "sz", expected: "100", losses: [SIZE_LOSS] },
  { look: { "font-size": "1.333px" }, target: "rPr", key: "sz", expected: "100", losses: [SIZE_LOSS] },
  { look: { "font-size": "1.334px" }, target: "rPr", key: "sz", expected: "100", losses: [] },
  { look: { "font-size": "5333px" }, target: "rPr", key: "sz", expected: "399975", losses: [] },
  { look: { "font-size": "5334px" }, target: "rPr", key: "sz", expected: "400000", losses: [SIZE_LOSS] },
  { look: { "letter-spacing": "-5334px" }, target: "rPr", key: "spc", expected: "-400000", losses: [SPACING_LOSS] },
  { look: { "letter-spacing": "-5333px" }, target: "rPr", key: "spc", expected: "-399975", losses: [] },
  { look: { "letter-spacing": "5333px" }, target: "rPr", key: "spc", expected: "399975", losses: [] },
  { look: { "letter-spacing": "5334px" }, target: "rPr", key: "spc", expected: "400000", losses: [SPACING_LOSS] },
  { look: { "line-height": "0px" }, target: "spcPts", key: "val", expected: "0", losses: [] },
  { look: { "line-height": "2112px" }, target: "spcPts", key: "val", expected: "158400", losses: [] },
  { look: { "line-height": "2113px" }, target: "spcPts", key: "val", expected: "158400", losses: [LEADING_LOSS] },
  { look: { "line-height": "2200px" }, target: "spcPts", key: "val", expected: "158400", losses: [LEADING_LOSS] },
  { look: { "font-size": "1500px", "line-height": "2250px" }, target: "spcPts", key: "val", expected: "158400", losses: [LEADING_LOSS] },
])("[SLIDE-44] extreme text metrics $look clamp to PowerPoint limits", async ({ look, target, key, expected, losses }) => {
  const result = await exported([{ text: "One" }], look);

  expect([attr(one(result.page, target), key), result.losses]).toStrictEqual([expected, losses]);
});
