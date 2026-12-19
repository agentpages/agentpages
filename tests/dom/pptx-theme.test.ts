import type { SlideElement, Theme } from "@agentpages/deck";
import { beforeEach, expect, test } from "vitest";
import { NO_THEME } from "../support/deck-html.ts";
import { all, attr, one, xml } from "../support/pptx-xml.ts";
import { exportOf, label, setup, slide, style } from "../support/pptx-layout.ts";

beforeEach(setup);

const STANDARD = {
  dk1: "000000", lt1: "ffffff", dk2: "44546a", lt2: "e7e6e6",
  accent1: "4472c4", accent2: "ed7d31", accent3: "a5a5a5", accent4: "ffc000", accent5: "5b9bd5", accent6: "70ad47",
  hlink: "0563c1", folHlink: "954f72",
};

const exported = async (theme: Partial<Theme>, elements: SlideElement[] = []) => {
  const { zip, page, losses } = await exportOf({ theme: { ...NO_THEME, ...theme }, slide: () => ({ slide: { ...slide, style: {}, elements }, contents: new Map([["label", { words: [{ text: "Words" }] }]]) }) });
  const part = await xml(zip, "ppt/theme/theme1.xml");
  const scheme = Object.fromEntries([...one(part, "clrScheme").children].map((slot) => [slot.localName, attr(one(slot, "srgbClr"), "val")]));
  return { page, scheme, fonts: all(part, "latin").map((font) => attr(font, "typeface")), losses };
};

const numbered = (count: number): Record<string, string> => Object.fromEntries(Array.from({ length: count }, (_, at) => [`tone-${String(at)}`, `#0000${String(10 + at)}`]));

test("[SLIDE-44] a theme without colours and fonts keeps the colours of PowerPoint and has a serif", async () => {
  const { scheme, fonts, losses } = await exported({});

  expect([scheme, fonts, losses]).toStrictEqual([STANDARD, ["serif", "serif"], []]);
});

test("[SLIDE-44] ink, paper and accent are the dark, the light and the first accent, and others take the free accents", async () => {
  const { scheme } = await exported({ colors: { soft: "#111111", ink: "#222222", paper: "#333333", accent: "#444444", same: "#222222", loud: "#555555" } });

  expect(scheme).toStrictEqual({ ...STANDARD, dk1: "222222", lt1: "333333", accent1: "444444", accent2: "111111", accent3: "555555" });
});

test("[SLIDE-44] a colour that is named as PowerPoint names one has that place, also before ink", async () => {
  const { scheme } = await exported({ colors: { ink: "#222222", dk1: "#111111", hlink: "#333333" } });

  expect(scheme).toStrictEqual({ ...STANDARD, dk1: "111111", hlink: "333333", accent1: "222222" });
});

test("[SLIDE-44] twelve colours fill the theme, accents first, and each one more is named as a loss", async () => {
  const { scheme, losses } = await exported({ colors: numbered(14) });
  const order = ["accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "dk1", "lt1", "dk2", "lt2", "hlink", "folHlink"];

  expect(order.map((slot) => scheme[slot])).toStrictEqual(Object.values(numbered(12)).map((colour) => colour.slice(1)));
  expect(losses).toStrictEqual(["Theme colour tone-12 kept as a literal", "Theme colour tone-13 kept as a literal"]);
});

test.each<{ what: string; theme: Partial<Theme>; expected: string[] }>([
  { what: "the fonts called heading and body", theme: { fonts: { heading: '"Gill Sans" , sans-serif', body: "Arial, sans-serif" } }, expected: ["Gill Sans", "Arial"] },
  { what: "the body for both when that is all there is", theme: { fonts: { body: "Arial" } }, expected: ["Arial", "Arial"] },
  { what: "the looks of slides and titles before those", theme: { fonts: { heading: "A", body: "B", head: "'Big Caslon', serif" }, kinds: { slide: { "font-family": "Verdana, serif" }, h1: { "font-family": "var(--head)" }, h2: { "font-family": "Times" } } }, expected: ["Big Caslon", "Verdana"] },
  { what: "the look of a second title when the first has no font", theme: { fonts: { heading: "A", body: "B" }, kinds: { h1: {}, h2: { "font-family": "Times" } } }, expected: ["Times", "B"] },
  { what: "a serif for a font that the theme lost", theme: { fonts: {}, kinds: { slide: { "font-family": "var(--gone)" } } }, expected: ["serif", "serif"] },
])("[SLIDE-44] the fonts of the theme are $what", async ({ theme, expected }) => {
  expect((await exported(theme)).fonts).toStrictEqual(expected);
});

test("[SLIDE-44] words name the font of the body or the headings, and any other by its first family", async () => {
  const fonts = { heading: "Georgia", body: "Arial" };
  const faces = await Promise.all(["Arial, sans-serif", "Georgia", '"Gill Sans", serif'].map(async (family) => {
    const { page } = await exported({ fonts }, [{ ...label, style: { ...style, "font-family": family } }]);
    return attr(one(page, "latin"), "typeface");
  }));

  expect(faces).toStrictEqual(["+mn-lt", "+mj-lt", "Gill Sans"]);
});

const lineOf = (colour: string): SlideElement => ({ ...label, kind: "line", style: { "border-top": `2px solid ${colour}` }, attributes: { from: { x: 0, y: 0 }, to: { x: 9, y: 9 } } });

/** The colour of a line and how much of it shows, in a theme with a few colours. */
const inkOf = async (colour: string): Promise<(string | null)[]> => {
  const { page } = await exported({ colors: { brand: "#123456", glass: "#12345680", full: "#abcdefff" } }, [lineOf(colour)]);
  const line = one(page, "cxnSp");
  return [...all(line, "schemeClr"), ...all(line, "srgbClr"), ...all(line, "alpha")].map((node) => node.getAttribute("val"));
};

test.each([
  ["var(--brand)", ["accent1"]],
  ["#123456", ["accent1"]],
  ["#123456ff", ["accent1"]],
  ["#12345680", ["accent2"]],
  ["#abcdef", ["accent3"]],
  ["#0000ff", ["0000ff"]],
  ["#65432180", ["654321", "50196"]],
  ["transparent", ["000000", "0"]],
  ["var(--gone)", ["000000", "0"]],
])("[SLIDE-44] a line of colour %s is %j", async (colour, expected) => {
  expect(await inkOf(colour)).toStrictEqual(expected);
});

test.each([
  ["rgb(18, 52, 86)", ["accent1"]],
  ["rgba(18, 52, 86, 0.5)", ["accent2"]],
  ["rgb(1, 2, 255)", ["0102ff"]],
  ["rgba(1, 2, 3, 0.25)", ["010203", "25098"]],
])("[SLIDE-44] words of the colour %s are %j", async (color, expected) => {
  const { page } = await exported({ colors: { brand: "#123456", glass: "#12345680" } }, [{ ...label, style: { ...style, color } }]);
  const run = one(page, "rPr");

  expect([...all(run, "schemeClr"), ...all(run, "srgbClr"), ...all(run, "alpha")].map((node) => node.getAttribute("val"))).toStrictEqual(expected);
});
