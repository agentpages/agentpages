import type { ElementContent, SlideElement, Style } from "@agentpages/deck";
import { beforeEach, expect, test } from "vitest";
import { all, attr, one, order } from "../support/pptx-xml.ts";
import { exportOf, label, lengths, render, setup, slide, style } from "../support/pptx-layout.ts";
import { browserWith, still } from "../support/pptx-pictures.ts";

beforeEach(setup);

const line = "2px solid #006655";
const sides = ["top", "right", "bottom", "left"] as const;
const around = (border: string): Style => Object.fromEntries(sides.map((side) => [`border-${side}`, border]));
const radius = (value: string): Style => Object.fromEntries(["top-left", "top-right", "bottom-left", "bottom-right"].map((corner) => [`border-${corner}-radius`, value]));
const styled = (look: Style, more: Partial<SlideElement> = {}): SlideElement => ({ ...label, ...more, style: { ...style, ...look } });
const words = new Map<string, ElementContent>([["label", { words: [{ text: "Words" }] }]]);

const lossesOf = async (element: SlideElement, contents = words) => (await render([element], contents)).losses;

const slideOf = (look: Style) => exportOf({ slide: () => ({ slide: { ...slide, style: look }, contents: words }) });

/** The names, kinds and pens of all objects of a page, in the order they are painted. */
const objects = (page: Document): string[] => all(page, "cNvPr").slice(1).map((node) => `${String(node.parentElement?.parentElement?.localName)} ${attr(node, "name")}`);

test.each([
  ["linear-gradient(#006655, #123456)", 5400000],
  ["linear-gradient(to right, #006655, #123456)", 0],
  ["linear-gradient(to bottom right, #006655, #123456)", 2700000],
  ["linear-gradient(to bottom, #006655, #123456)", 5400000],
  ["linear-gradient(to bottom left, #006655, #123456)", 8100000],
  ["linear-gradient(to left, #006655, #123456)", 10800000],
  ["linear-gradient(to top left, #006655, #123456)", 13500000],
  ["linear-gradient(to top, #006655, #123456)", 16200000],
  ["linear-gradient(to top right, #006655, #123456)", 18900000],
  ["linear-gradient(120deg, #006655, #123456)", 1800000],
])("[SLIDE-44] %s is a gradient at the angle %i", async (background, angle) => {
  const { page, losses } = await slideOf({ background });

  expect(losses).toStrictEqual([]);
  expect(attr(one(page, "lin"), "ang")).toBe(String(angle));
  expect(all(one(page, "bg"), "schemeClr").map((node) => attr(node, "val"))).toStrictEqual(["accent1", "dk1"]);
});

test("[SLIDE-44] a radial gradient goes from the middle, and one of another form is a loss", async () => {
  const forms = ["", "circle, ", "circle at 10% 20%, ", "circle closest-side, "];
  const slides = await Promise.all(forms.map((form) => slideOf({ background: `radial-gradient(${form}#006655, #123456)` })));

  expect(slides.map(({ page }) => attr(one(page, "path"), "path"))).toStrictEqual(forms.map(() => "circle"));
  expect(slides.map(({ losses }) => losses)).toStrictEqual([[], [], ["Radial gradient geometry"], ["Radial gradient geometry"]]);
});

test("[SLIDE-44] a background of more than one gradient of two colours is its colour only, and says so", async () => {
  const two = "linear-gradient(#006655, #123456)";
  const slides = await Promise.all([`${two}, ${two}, #006655`, "linear-gradient(#006655, #123456, #fedcba), #006655"].map((background) => slideOf({ background })));

  expect(slides.map(({ losses }) => losses)).toStrictEqual([["Unsupported background image"], ["Unsupported background image"]]);
  expect(slides.map(({ page }) => order(one(page, "bgPr")))).toStrictEqual(["solidFill", "solidFill"]);
});

test("[SLIDE-44] where a gradient is, how large it is and where it changes are losses", async () => {
  const gradient = "linear-gradient(#006655, #123456)";
  const kept = [`${gradient} 0% 0% / auto auto`, `${gradient} 0px 0px`, `${gradient}, #fedcba`, "linear-gradient(#006655 0%, #123456 100%)", "radial-gradient(circle at 50% 0%, #006655, #123456)"];
  const lost = [`${gradient} 0px 0px / 20px auto`, `${gradient} 0px 10px`, `${gradient} 10px 0px`, "linear-gradient(#006655 20%, #123456)", "linear-gradient(#006655, #123456 8px)"];
  const losses = await Promise.all([...kept, ...lost].map(async (background) => (await slideOf({ background })).losses));

  expect(losses).toStrictEqual([[], [], [], [], ["Radial gradient geometry"], ["Background size"], ["Background position"], ["Background position"], ["Gradient stop positions"], ["Gradient stop positions"]]);
});

test("[SLIDE-44] a translucent gradient is composited over its underlying background colour", async () => {
  const solid = await slideOf({ background: "linear-gradient(rgba(0, 0, 0, 0), rgba(0, 0, 0, 0.5)), #ffffff" });
  const mixed = await slideOf({ background: "linear-gradient(rgba(0, 0, 0, 0.5), rgba(0, 0, 0, 0.5)), rgba(255, 255, 255, 0.5)" });

  expect([solid.losses, mixed.losses]).toStrictEqual([[], []]);
  expect(all(one(solid.page, "bg"), "srgbClr").map((node) => [attr(node, "val"), all(node, "alpha").length])).toStrictEqual([["ffffff", 0], ["808080", 0]]);
  expect(all(one(mixed.page, "bg"), "srgbClr").map((node) => [attr(node, "val"), attr(one(node, "alpha"), "val")])).toStrictEqual([["555555", "74902"], ["555555", "74902"]]);
});

test("[SLIDE-44] a clear background is none", async () => {
  const slides = await Promise.all(["transparent", "rgba(0, 0, 0, 0)"].map((color) => slideOf({ background: color })));

  expect(slides.map(({ page }) => all(page, "bg").length)).toStrictEqual([0, 0]);
});

test("[SLIDE-44] a slide that is turned or has a border says so, and one without does not", async () => {
  const looks: Style[] = [{ transform: "rotate(2deg)" }, { transform: "none" }, { "border-top": "0px solid #006655" }, { "border-bottom": line }, { opacity: "0.5" }, { opacity: "1" }];
  const slides = await Promise.all(looks.map(slideOf));

  expect(slides.map(({ losses }) => losses)).toStrictEqual([["Slide rotation"], [], [], ["Slide border"], ["Element opacity"], []]);
});

test("[SLIDE-44] only corners other than those of the shape are a loss", async () => {
  const shaped = (shape: NonNullable<SlideElement["attributes"]["shape"]>, look: Style = {}): SlideElement => styled(look, { kind: "shape", attributes: { shape } });
  const kept = [shaped("rounded"), shaped("ellipse"), shaped("rect"), styled(radius("0px")), shaped("rounded", radius("24px"))];
  const lost = [shaped("rounded", radius("8px")), shaped("ellipse", radius("24px")), shaped("rect", radius("24px")), ...Object.keys(radius("1px")).map((corner) => styled({ [corner]: "3px" }))];

  expect(await Promise.all(kept.map((element) => lossesOf(element)))).toStrictEqual(kept.map(() => []));
  expect(await Promise.all(lost.map((element) => lossesOf(element)))).toStrictEqual(lost.map(() => ["Custom corner radius"]));
});

test("[SLIDE-44] each way that an element enters at a click is a loss", async () => {
  expect(await lossesOf({ ...label, attributes: { step: 1 } })).toStrictEqual(["Click animation"]);
  expect(await lossesOf({ ...label, attributes: { enter: "fade" } })).toStrictEqual(["Click animation"]);
});

test("[SLIDE-44] the line under words is a loss when its colour or thickness is its own", async () => {
  const under = { "text-decoration": "underline" };
  const looks: Style[] = [{ ...under, "text-decoration-color": "#123456" }, { ...under, "text-decoration-thickness": "3px" }, { ...under, "text-decoration-color": style.color, "text-decoration-thickness": "auto" }, { "text-decoration-thickness": "3px" }];

  expect(await Promise.all(looks.map((look) => lossesOf(styled(look))))).toStrictEqual([["text-decoration-color"], ["text-decoration-thickness"], [], []]);
});

test("[SLIDE-44] words in a line lose what only a box can have", async () => {
  const looks: Style[] = [{ transform: "rotate(3deg)" }, { "vertical-align": "middle" }, { "vertical-align": "top" }, { "vertical-align": "bottom" }, { "vertical-align": "baseline" }, { background: "linear-gradient(#006655, #123456)" }, { "border-left": line }, { opacity: "0.5" }];
  const losses = await Promise.all(looks.map((look) => lossesOf(label, new Map([["label", { words: [{ text: "Words", look }] }]]))));

  expect(losses).toStrictEqual([["Inline transform"], ["Inline vertical-align"], ["Inline vertical-align"], ["Inline vertical-align"], [], ["Inline background"], ["Inline border"], ["Element opacity"]]);
});

test("[SLIDE-44] how a picture fills its box is a loss, with where it is when that is said", async () => {
  browserWith();
  const fits: Style[] = [{}, { "object-fit": "fill" }, { "object-fit": "cover", "object-position": "50% 50%" }, { "object-fit": "contain", "object-position": "0% 50%" }];
  const losses = await Promise.all(fits.map((fit) => lossesOf({ ...still("drawing"), style: { ...style, ...fit } }, new Map([["label", { svg: "<path/>" }]]))));

  expect(losses.map((each) => each.filter((loss) => loss !== "drawing exported as a static picture"))).toStrictEqual([[], [], ["Picture fit cover"], ["Picture fit contain", "object-position"]]);
});

test("[SLIDE-44] the fill and the border of what has none of its own are a shape behind it", async () => {
  browserWith();
  const picture = new Map([["label", { svg: "<path/>" }]]);
  const look = async (own: Style) => (await render([{ ...still("drawing"), style: { ...style, ...own } }], picture)).page;
  const [filled, bordered, divided, both, plain] = await Promise.all([look({ background: "#006655" }), look(around(line)), look({ "border-right": line }), look({ background: "#006655", "border-right": line }), look({})]);

  expect(objects(filled)).toStrictEqual(["grpSp label", "sp label:back", "pic label:body"]);
  expect(order(one(one(filled, "sp"), "spPr"))).toBe("xfrm prstGeom solidFill ln");
  expect(objects(bordered)).toStrictEqual(["grpSp label", "sp label:back", "pic label:body"]);
  expect(lengths(one(one(bordered, "sp"), "ln"), ["w"])).toStrictEqual([2]);
  expect(attr(one(bordered, "prstGeom"), "prst")).toBe("rect");
  expect(objects(divided)).toStrictEqual(["grpSp label", "pic label:body", "cxnSp label:right"]);
  expect([attr(one(one(divided, "cxnSp"), "prstGeom"), "prst"), attr(one(divided, "tailEnd"), "type")]).toStrictEqual(["straightConnector1", "none"]);
  expect(objects(both)).toStrictEqual(["grpSp label", "sp label:back", "pic label:body", "cxnSp label:right"]);
  expect(objects(plain)).toStrictEqual(["pic label"]);
});

test("[SLIDE-44] a group has its children in it, over its own fill and under its own rules", async () => {
  const group = styled({ background: "#123456", "border-top": line, transform: "rotate(10deg)" }, { id: "group", kind: "group", children: [label] });
  const { page } = await render([group], words);

  expect(objects(page)).toStrictEqual(["grpSp group", "sp group:back", "sp label", "cxnSp group:top"]);
  expect(all(page, "xfrm").map((node) => attr(node, "rot"))).toStrictEqual(["600000", "0", "0", "0"]);
});

test("[SLIDE-44] words with rules keep their fill, straight in the turned group that holds both", async () => {
  const { page } = await render([styled({ background: "#123456", "border-right": line, transform: "rotate(10deg)" })], words);

  expect(objects(page)).toStrictEqual(["grpSp label", "sp label:body", "cxnSp label:right"]);
  expect(all(page, "xfrm").map((node) => attr(node, "rot"))).toStrictEqual(["600000", "0", "0"]);
  expect(order(one(one(page, "sp"), "spPr"))).toBe("xfrm prstGeom solidFill ln");
});

test("[SLIDE-44] a shape that is no box has the fill and the border that are drawn behind its words", async () => {
  const star = styled({ background: "#123456", "border-top": "3px dotted #006655" }, { id: "star", kind: "shape", attributes: { shape: "star" }, children: [label] });
  const { page } = await render([star], words);

  expect(objects(page)).toStrictEqual(["sp star"]);
  expect(attr(one(page, "prstGeom"), "prst")).toBe("star5");
  expect(order(one(page, "spPr"))).toBe("xfrm prstGeom solidFill ln");
  expect(attr(one(one(page, "spPr"), "schemeClr"), "val")).toBe("dk1");
  expect([lengths(one(page, "ln"), ["w"]), attr(one(page, "prstDash"), "val")]).toStrictEqual([[3], "sysDot"]);
  expect(all(page, "t").map((node) => node.textContent)).toStrictEqual(["Words"]);
});

test("[SLIDE-44] a shape in a group keeps its own form behind what it holds", async () => {
  const disc = styled({}, { id: "disc", kind: "shape", attributes: { shape: "ellipse" }, children: [label, { ...label, id: "other" }] });
  const { page } = await render([disc, styled({}, { id: "box", kind: "shape", attributes: {}, children: [{ ...label, id: "a" }, { ...label, id: "b" }] })], words);

  expect(objects(page)).toStrictEqual(["grpSp disc", "sp disc:back", "sp label", "sp other", "grpSp box", "sp box:back", "sp a", "sp b"]);
  expect(all(page, "prstGeom").map((node) => attr(node, "prst"))).toStrictEqual(["ellipse", "rect", "rect", "rect", "rect", "rect"]);
});
