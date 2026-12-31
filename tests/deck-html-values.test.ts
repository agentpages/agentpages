import type { Style } from "@agentpages/deck";
import { expect, test } from "vitest";
import { accepted, refused } from "./support/deck-html.js";
import { keptBy } from "./support/deck-looks.js";

const styled = (css: string): string => `<section><p style='${css}' id="a">x</p></section>`;

/** Each value as CSS has it, beside the one form that the store has for it. */
const VALUES: readonly [property: string, forms: Readonly<Record<string, string>>][] = [
  ["font-size", { "xx-small": "9px", "x-small": "10px", small: "13px", medium: "16px", large: "18px", "x-large": "24px", "xx-large": "32px", "150%": "24px", "calc(50% + 2px)": "10px", "calc((50% + 1em) / 2)": "12px", "2em": "32px" }],
  ["font-weight", { normal: "400", bold: "700", BOLD: "700", "500": "500", bolder: "700", lighter: "100" }],
  ["font-style", { italic: "italic", normal: "normal", oblique: "italic", "oblique 10deg": "italic" }],
  ["line-height", { "1.5": "1.5", "150%": "24px", "1.5em": "24px", "20px": "20px", normal: "normal", "calc(1 + .25)": "1.25", "calc(3 - 1.5)": "1.5", "calc(2 * .75)": "1.5", "calc(3 / 2)": "1.5", "calc(100% + 4px)": "20px", "0": "0" }],
  ["letter-spacing", { normal: "0px", "0": "0px", ".05em": "0.05em", "-.1EM": "-0.1em", "1pt": "1.333px", "calc(1em + 1px)": "17px" }],
  ["font-family", { '"Gill Sans", serif': '"Gill Sans", serif', "Gill Sans,serif": "Gill Sans, serif", '"Inter"': '"Inter"', "Avenir Next Condensed": "Avenir Next Condensed", Georgia: "Georgia" }],
  ["opacity", { "50%": "0.5", ".25": "0.25", "0": "0", "0%": "0", "12.5%": "0.125", "1": "1" }],
  ["width", { "max(0%, 50%)": "50%", "max(0px, 5px)": "5px", "CLAMP(10%, 5%, 30%)": "10%", "clamp(1px, 9px, 5px)": "5px", "clamp(1px, 3px, 5px)": "3px", "clamp(9px, 1px, 5px)": "9px" }],
  ["z-index", { "0": "0", "3": "3", "-2": "-2" }],
  ["flex-grow", { "0": "0", "2": "2" }],
  ["flex-shrink", { "0": "0", "3": "3" }],
  ["grid-column", { "1 / 3": "1 / 3", "span 2": "span 2", "SPAN 2 / AUTO": "span 2 / auto", "1 / -1": "1 / -1" }],
  ["min-height", { auto: "0px", "0": "0px", "50%": "50%" }],
  ["text-decoration-thickness", { "from-font": "auto", auto: "auto", "2px": "2px" }],
  ["object-position", { "left top": "0% 0%", "top left": "0% 0%", right: "100% 50%", "0 10px": "0px 10px" }],
  ["border-top-left-radius", { "0": "0px", "50%": "50%", "0.0": "0px" }],
  ["filter", { "blur(0)": "blur(0px)", "BLUR(1em)": "blur(16px)", NONE: "none" }],
  ["transform", { "rotate(0)": "rotate(0deg)", "ROTATE(.5TURN)": "rotate(180deg)", "rotate(10deg)": "rotate(10deg)" }],
  ["grid-template-columns", { "repeat(2, 1fr 10%)": "repeat(2, 1fr 10%)", "minmax(0,1fr) AUTO": "minmax(0px, 1fr) auto", "0 1fr": "0px 1fr" }],
  ["box-shadow", { "red 0 1px": "0px 1px #ff0000", "0 1px 2px 3px #00f": "0px 1px 2px 3px #0000ff", "0 1px": "0px 1px #000000", "0 0 1em rgba(0,0,0,.5)": "0px 0px 16px #00000080", none: "none", NONE: "none" }],
  ["text-shadow", { "1px 2px red": "1px 2px 0px #ff0000", "red 1px 2px 3px": "1px 2px 3px #ff0000", "1px 2px": "1px 2px 0px #000000", none: "none" }],
  [
    "background",
    {
      "linear-gradient(0, red, blue)": "linear-gradient(0deg, #ff0000, #0000ff)",
      "linear-gradient(red 0, blue 50%)": "linear-gradient(#ff0000 0px, #0000ff 50%)",
      "linear-gradient(45deg, red)": "linear-gradient(45deg, #ff0000, #ff0000)",
      "linear-gradient(TO LEFT, red 10% 20%, currentcolor)": "linear-gradient(to left, #ff0000 10% 20%, #000000)",
      "linear-gradient(red, rgb(0 0 255 / 50%), transparent)": "linear-gradient(#ff0000, #0000ff80, transparent)",
      "radial-gradient(red, blue)": "radial-gradient(#ff0000, #0000ff)",
      "radial-gradient(red)": "radial-gradient(#ff0000, #ff0000)",
      "radial-gradient(at left, red, blue)": "radial-gradient(at 0% 50%, #ff0000, #0000ff)",
      "radial-gradient(circle AT 0 10px, red, blue)": "radial-gradient(circle at 0px 10px, #ff0000, #0000ff)",
      "radial-gradient(circle 0, red, blue)": "radial-gradient(circle 0px, #ff0000, #0000ff)",
    },
  ],
];

const CASES = VALUES.flatMap(([property, forms]) => Object.entries(forms).map(([written, stored]): [property: string, written: string, stored: string] => [property, written, stored]));

test.for(CASES)("[DECK-3] %s: %s is stored as %s", ([property, written, stored]) => {
  expect(keptBy("a", styled(`position:relative;${property}:${written}`))).toMatchObject({ [property]: stored });
});

/** What `bolder` and `lighter` are beside each weight, by the table of CSS. */
const BESIDE: readonly [around: string, bolder: string, lighter: string][] = [
  ["100", "400", "100"], ["200", "400", "100"], ["300", "400", "100"], ["400", "700", "100"], ["500", "700", "100"],
  ["600", "900", "400"], ["700", "900", "400"], ["800", "900", "700"], ["900", "900", "700"],
];

test.for(BESIDE)("[DECK-3] in words of weight %s, bolder is %s and lighter is %s", ([around, bolder, lighter]) => {
  const weights = ["bolder", "lighter"].map((word) => keptBy("a", `<section style="font-weight:${around}"><p id="a" style="font-weight:${word}">x</p></section>`));
  expect(weights).toEqual([{ "font-weight": bolder }, { "font-weight": lighter }]);
});

const UNFIT: readonly [css: string, message: string][] = [
  ["line-height:1 2", 'line-height is "1 2", and takes a number such as 1.2, px or normal'],
  ["opacity:50% 50%", 'opacity is "50% 50%", and takes a number from 0 to 1'],
  ["letter-spacing:1em 1em", 'letter-spacing is "1em 1em", and takes px or em'],
  ["font-size:large small", 'font-size is "large small", and takes px, such as 24px'],
  ["font-style:italic oblique", 'font-style is "italic oblique", and takes normal, italic'],
  ["box-shadow:red", 'box-shadow is "red", and takes one shadow'],
  ["box-shadow:1px 1px red blue", 'box-shadow is "1px 1px red blue", and takes one shadow'],
  ["box-shadow:none none", 'box-shadow is "none none", and takes one shadow'],
  ["box-shadow:0 1px red INSET", "box-shadow: A shadow inside an element is not kept. Use a border, or a gradient as its background"],
  ["text-shadow:1px red", 'text-shadow is "1px red", and takes one shadow: right, down, blur and a colour'],
  ["text-shadow:1px 1px 1px 1px red", 'text-shadow is "1px 1px 1px 1px red", and takes one shadow: right, down, blur and a colour'],
  ["transform:rotate(0px)", 'transform is "rotate(0px)", and takes rotate(12deg) or none'],
  ["transform:rotate()", 'transform is "rotate()", and takes rotate(12deg) or none'],
  ["transform:rotate(0 0)", 'transform is "rotate(0 0)", and takes rotate(12deg) or none'],
  ["background:linear-gradient(0px, red, blue)", 'background is "linear-gradient(0px, red, blue)", and takes'],
  ["width:clamp(1px, 2px, 3px, 4px)", "width: clamp() takes three sizes: the least, the one wanted and the most"],
  ["width:calc(50% * 50%)", "width: A length is multiplied only by a number"],
  ["width:calc(50px / 50%)", "width: A length is divided only by a number, and not by 0"],
  ["display:var(--x)", "display: var(--x) is not set"],
  ["display:flex wrap", 'display is "flex wrap", and takes block, flex, grid'],
  ["background:linear-gradient(12px, red, blue)", "A picture is url(file:<id>) with cover, contain or 100%, and what else there is can be drawn in an <svg>"],
  ["color:red blue", 'color is "red blue", and takes a hex colour'],
  ["vertical-align:2px", 'vertical-align is "2px", and takes baseline, top, middle, bottom. It is for the cells of a table.'],
];

test.for(UNFIT)("[DECK-3] %s is refused with what may stand there", ([css, message]) => {
  expect(refused(styled(css))).toEqual([expect.stringContaining(message)]);
});

const SLIDE_HAS_NONE: readonly [names: readonly string[], instead: string][] = [
  [["clip-path", "mask", "mask-image", "-webkit-mask-image", "background-clip", "-webkit-background-clip", "-webkit-text-stroke"], "Draw it in an <svg>"],
  [["-webkit-text-fill-color"], "Use color, or draw the words in an <svg> with a gradient"],
  [["backdrop-filter"], "Use a background that is half clear, such as #ffffff80"],
  [["float", "clear", "column-count", "columns"], "Use a flex or grid group with a gap"],
  [["grid-template-rows", "grid-template-areas", "grid-template", "grid-row", "grid-auto-flow", "grid-auto-rows", "grid-area"], "Give grid-template-columns, and put each row's extra parts in a group of their own"],
  [["justify-items", "justify-self"], "Use a flex group with align-items, or align-self on each"],
  [["align-content"], "Use a flex group with justify-content"],
  [["box-sizing"], "Leave it out: every width has the padding and the border in it"],
  [["animation", "animation-name"], "A slide does not move by CSS. For a reveal, put step=\"1\" and enter=\"fade\", \"rise\" or \"pop\" on the element"],
  [["min-width"], "Give a width, or flex"],
  [["max-height"], "Give a height"],
  [["aspect-ratio"], "Give a width and a height"],
  [["transform-origin"], "Leave it out: an element turns about its middle. Use left and top to place it"],
  [["scale"], "Give the width, the height and the font-size you want"],
  [["translate"], "Use left and top, a margin, or a flex group that centres"],
  [["border-image"], "Use a border of one colour, or draw it in an <svg>"],
  [["border-spacing"], "Leave it out: cells touch. Give them padding, or use a grid group of boxes"],
  [["border-collapse"], "Leave it out, or write collapse: the borders of cells are one"],
  [["text-decoration-style"], "The line under words is solid: leave the style out, or draw another line in an <svg>"],
  [["text-indent"], "Use padding-left"],
  [["text-overflow"], "Make the box wide enough for its words"],
  [["outline", "outline-offset"], "Use a border"],
  [["direction"], 'Put dir="rtl" on the element'],
];

test.for(SLIDE_HAS_NONE.flatMap(([names, instead]) => names.map((name): [string, string] => [name, instead])))("[DECK-3] %s is refused with what to write for it: %s", ([name, instead]) => {
  expect(refused(styled(`${name}:odd`))).toEqual([`line 1, column 20, <p id="a">: ${name} is not kept. ${instead}`]);
});

test("[DECK-3] words in a line are cut at no box, and the refusal says what is", () => {
  expect(refused('<section><p>x <b style="overflow:hidden">y</b></p></section>')).toEqual([
    "line 1, column 25, <b>: overflow is not kept. Leave it out: a slide is cut at its edge, and a picture at its own box, with object-fit and border-radius",
  ]);
});

test.for(["align-content", "justify-items"])("[DECK-3] %s: start in a grid with columns keeps its children from filling it, so it is refused", (name) => {
  const grid = (value: string): string[] => refused(`<section><div style="display:grid;grid-template-columns:1fr 1fr;${name}:${value}"><p>x</p><p>y</p></div></section>`);
  expect([grid("stretch"), grid("normal")]).toEqual([[], []]);
  expect(grid("start")).toEqual([expect.stringContaining(`${name} is not kept.`)]);
});

test("[DECK-3] a property that no slide has is refused with those there are", () => {
  expect(refused(styled("constructor:1"))).toEqual([expect.stringMatching(/^line 1, column 20, <p id="a">: There is no constructor here\. There are: position, left, .*, writing-mode$/u)]);
});

test("[DECK-3] a size in em of the words is beside the words around, and any other beside its own", () => {
  const { slides } = accepted('<section style="font-size:20px"><p style="font-size:2em;line-height:50%;width:2em">x</p></section>');
  const stored: Style = { "font-size": "40px", "line-height": "20px", width: "80px" };
  expect(slides[0]?.slide.elements[0]?.style).toEqual(stored);
});
