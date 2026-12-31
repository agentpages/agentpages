import type { ElementContent, Style } from "@agentpages/deck";
import { expect, test } from "vitest";
import { accepted, refused } from "./support/deck-html.js";
import { elementsOf, keptBy, OLD_DECK, ruled } from "./support/deck-looks.js";

const contentOf = (id: string, html: string): ElementContent | undefined => accepted(html, OLD_DECK).contents.get(id);

const SIDES = ["top", "right", "bottom", "left"];

/** What CSS says properties are when nothing sets them, in the form the store has. */
const BY_INITIAL: readonly [value: string, names: readonly string[]][] = [
  ["auto", ["left", "top", "right", "bottom", "z-index", "width", "height", "align-self", "flex-basis", "grid-column", "text-decoration-thickness"]],
  ["0px", ["min-height", "row-gap", "column-gap", "letter-spacing", ...SIDES.flatMap((side) => [`margin-${side}`, `padding-${side}`])]],
  ["0px", ["border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius"]],
  ["none", ["max-width", "grid-template-columns", "box-shadow", "filter", "transform", "text-transform", "text-shadow", "text-decoration", ...SIDES.map((side) => `border-${side}`)]],
  ["normal", ["justify-content", "align-items", "mix-blend-mode", "font-style", "font-variant-numeric", "line-height", "white-space"]],
  ["0", ["flex-grow"]],
  ["1", ["flex-shrink", "opacity"]],
  ["row", ["flex-direction"]],
  ["baseline", ["vertical-align"]],
  ["fill", ["object-fit"]],
  ["50% 50%", ["object-position"]],
  ["#000000", ["color"]],
  ["serif", ["font-family"]],
  ["16px", ["font-size"]],
  ["400", ["font-weight"]],
  ["start", ["text-align"]],
  ["wrap", ["text-wrap"]],
  ["horizontal-tb", ["writing-mode"]],
];

const INITIALS = BY_INITIAL.flatMap(([value, names]) => names.map((name): [name: string, value: string] => [name, value]));

/** An element that stands at no level of its own keeps none. */
const SAID = INITIALS.filter(([name]) => name !== "z-index");

test.for(SAID)("[DECK-3] %s: initial is %s, as in CSS", ([name, value]) => {
  expect(keptBy("a", `<section><div id="a" style="position:absolute;${name}:initial"><p>x</p></div></section>`)).toMatchObject({ [name]: value });
});

test.for([...INITIALS, ["position", "relative"], ["display", "block"], ["background", "transparent"]])("[DECK-3] a rule that sets %s to %s, which it is anyway, leaves nothing to keep", ([name, value]) => {
  expect(keptBy("a", ruled(`div{${name}:${value}}`, '<div id="a"><p>x</p></div>'))).toEqual({});
});

/** Each property that CSS hands down, with a value that is not its first. */
const HANDED_DOWN: Style = {
  color: "#ff0000", "font-family": "Georgia", "font-size": "30px", "font-weight": "700", "font-style": "italic", "font-variant-numeric": "tabular-nums",
  "line-height": "1.2", "letter-spacing": "2px", "text-align": "center", "text-transform": "uppercase", "text-shadow": "1px 1px 1px #ff0000", "white-space": "nowrap", "text-wrap": "balance", "writing-mode": "vertical-rl",
};

test.for(Object.entries(HANDED_DOWN))("[DECK-3] %s: %s goes from an element to those in it, which do not keep it again", ([name, value]) => {
  const html = ruled(`div,p{${name}:${value}}`, '<div id="g"><p id="a">x</p></div>');
  expect([keptBy("g", html), keptBy("a", html)]).toEqual([{ [name]: value }, {}]);
});

const KEPT_BY_EACH: Style = { opacity: "0.5", width: "50%", background: "#ff0000", "border-top": "1px solid #ff0000", "text-decoration": "underline", "vertical-align": "top", filter: "blur(2px)" };

test.for(Object.entries(KEPT_BY_EACH))("[DECK-3] %s: %s is for one element alone, so one in another keeps it too", ([name, value]) => {
  const html = ruled(`div,p{${name}:${value}}`, '<div id="g"><p id="a">x</p></div>');
  expect([keptBy("g", html), keptBy("a", html)]).toEqual([{ [name]: value }, { [name]: value }]);
});

/** What every browser shows of a tag, with words of 16px around it. */
const TAGS: readonly [tag: string, css: string][] = [
  ["h1", "font-size:32px;font-weight:bold"],
  ["h2", "font-size:24px;font-weight:bold"],
  ["h3", "font-size:18.72px;font-weight:bold"],
  ["pre", "font-family:monospace;white-space:pre"],
  ['shape kind="rect"', "display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center"],
];

const elementOf = (tag: string): string => `<${tag} id="a">x</${tag.replace(/ .*/u, "")}>`;

test.for(TAGS)("[DECK-3] a rule that says what a browser shows of <%s> leaves nothing to keep", ([tag, css]) => {
  expect(keptBy("a", ruled(`#a{${css}}`, elementOf(tag)))).toEqual({});
  expect(keptBy("a", ruled("", elementOf(tag)))).toEqual({});
});

const PLAIN = new Map([["display", "block"]]);

const namesKept = (tag: string, name: string): string[] => Object.keys(keptBy("a", ruled(`#a{${name}:${PLAIN.get(name) ?? "initial"}}`, elementOf(tag))) ?? {});

const SAID_BY_TAGS = TAGS.flatMap(([tag, css]) => css.split(";").map((one): [tag: string, name: string] => [tag, one.replace(/:.*/u, "")]));

test.for(SAID_BY_TAGS)("[DECK-3] <%s> without its %s is another look", ([tag, name]) => {
  expect(namesKept(tag, name)).toEqual([name]);
});

test.for([
  ["h4", "h3", { "font-size": "16px" }],
  ["h5", "h3", { "font-size": "13.28px" }],
  ["h6", "h3", { "font-size": "10.72px" }],
  ["address", "div", { "font-style": "italic" }],
] as const)("[DECK-3] a slide has no <%s>, so it is a <%s> that keeps the look of a browser", ([tag, , look]) => {
  expect(keptBy("a", ruled("", `<${tag} id="a">x</${tag}>`))).toEqual(look);
});

test("[DECK-3] a black line under red words is kept, for it would be red", () => {
  const css = "p{color:red;text-decoration:underline;text-decoration-color:black}";
  expect(keptBy("a", ruled(css, '<p id="a">x</p>'))).toEqual({ color: "#ff0000", "text-decoration": "underline", "text-decoration-color": "#000000" });
});

test("[DECK-3] an <hr> has the line of a browser, which a rule can say again", () => {
  const line = "border-top:1px solid #9a9a9a;border-right:1px solid #eee;border-bottom:1px solid #eee;border-left:1px solid #9a9a9a";
  expect(keptBy("a", ruled(`hr{${line}}`, '<hr id="a">'))).toEqual(keptBy("a", ruled("", '<hr id="a">')));
});

const LINE_TAGS: readonly [tag: string, css: string][] = [
  ["b", "font-weight:700"], ["strong", "font-weight:700"],
  ["i", "font-style:italic"], ["em", "font-style:italic"], ["cite", "font-style:italic"], ["dfn", "font-style:italic"], ["var", "font-style:italic"],
  ["u", "text-decoration:underline"], ["ins", "text-decoration:underline"],
  ["s", "text-decoration:line-through"], ["del", "text-decoration:line-through"],
  ["code", "font-family:monospace"], ["kbd", "font-family:monospace"], ["samp", "font-family:monospace"],
  ["sup", "font-size:13.333px"], ["sub", "font-size:13.333px"],
  ["a", "text-decoration:underline"],
];

const inLine = (tag: string): string => (tag === "a" ? '<a href="#b">y</a>' : `<${tag}>y</${tag}>`);

test.for(LINE_TAGS)("[DECK-3] what a browser shows of <%s> in a line is in its mark, and is not a look beside it", ([tag, css]) => {
  const write = (style: string): ElementContent | undefined => contentOf("a", ruled(`${tag}{${style}}`, `<p id="a">x ${inLine(tag)}</p><p id="b">b</p>`));
  expect(write(css)).toEqual(write(""));
  expect(JSON.stringify(write(""))).not.toContain("look");
});

test("[DECK-3] an <a> that leads nowhere has no line under it, as in a browser", () => {
  expect(contentOf("a", '<section><p id="a"><a>x</a> y</p></section>')).toEqual({ words: [{ text: "x y" }] });
});

test.for([
  ["small", { "font-size": "13.333px" }],
  ["mark", { background: "#ffff00", color: "#000000" }],
] as const)("[DECK-3] <%s> has no mark, so its words keep the look of a browser", ([tag, look]) => {
  expect(contentOf("a", `<section style="color:red"><p id="a">x <${tag}>y</${tag}></p></section>`)).toEqual({ words: [{ text: "x " }, { text: "y", look }] });
});

test("[DECK-3] the words of a cell stand as in a browser: a <th> bold and in the middle", () => {
  const css = "th{font-weight:bold;text-align:center;vertical-align:middle}td{vertical-align:middle}";
  expect(contentOf("a", ruled(css, '<table id="a"><tr><th>x</th><td>y</td></tr></table>'))).toEqual({
    rows: [[{ header: true, classes: [], style: {}, words: [{ text: "x" }] }, { header: false, classes: [], style: {}, words: [{ text: "y" }] }]],
  });
});

test.for([
  ["th", "font-weight", "400"],
  ["th", "text-align", "left"],
  ["th", "vertical-align", "top"],
  ["td", "vertical-align", "baseline"],
] as const)("[DECK-3] a <%s> with %s: %s keeps it, for a browser shows another", ([tag, name, value]) => {
  expect(contentOf("a", ruled(`${tag}{${name}:${value}}`, `<table id="a"><tr><${tag}>x</${tag}></tr></table>`))).toMatchObject({ rows: [[{ style: { [name]: value } }]] });
});

test("[DECK-3] words beside each other with the same look are one, in whatever order it is written", () => {
  const html = '<section><p id="a"><span style="color:red;opacity:1;background:#00ff00">x</span><span style="background:#00ff00;color:red">y</span></p></section>';
  expect(contentOf("a", html)).toEqual({ words: [{ text: "xy", look: { color: "#ff0000", background: "#00ff00" } }] });
});

const WIDE: readonly [css: string, stored: Style][] = [
  ["color:inherit", { color: "#ff0000" }],
  ["color:unset", { color: "#ff0000" }],
  ["color:revert", { color: "#ff0000" }],
  ["color:initial", { color: "#000000" }],
  ["opacity:inherit", { opacity: "0.5" }],
  ["opacity:unset", { opacity: "1" }],
  ["opacity:revert", { opacity: "1" }],
  ["opacity:initial", { opacity: "1" }],
  ["filter:inherit", { filter: "none" }],
  ["text-decoration-color:initial", { "text-decoration-color": "#ff0000" }],
];

test.for(WIDE)("[DECK-3] %s in an element that is red and half clear is as in CSS", ([css, stored]) => {
  expect(keptBy("a", `<section><div style="color:red;opacity:.5"><p id="a" style="${css}">x</p></div></section>`)).toEqual(stored);
});

test("[DECK-3] the looks of elements stand in one order, whatever the order of the CSS", () => {
  const looks = elementsOf('<section><p style="white-space:pre;color:red;opacity:.5;padding-left:1px;width:2px">x</p></section>').map(({ style }) => Object.keys(style));
  expect(looks).toEqual([["width", "padding-left", "opacity", "color", "white-space"]]);
});

const SIZED: readonly [tag: string, html: (size: string) => string][] = [
  ["img", (size) => `<img id="a" src="file:dusk" alt="" ${size}>`],
  ["video", (size) => `<video id="a" src="file:dusk" ${size}></video>`],
  ["frame", (size) => `<frame id="a" page="3f2b8c1e-0d4a-4b7e-9c55-1a2b3c4d5e6f" ${size}></frame>`],
  ["svg", (size) => `<svg id="a" viewBox="0 0 1 1" ${size}><path d="M0 0"/></svg>`],
  ["table", (size) => `<table id="a" ${size}><tr><td>x</td></tr></table>`],
];

test.for(SIZED)("[DECK-3] width and height of <%s> are its size in px, under every rule and its own style", ([, html]) => {
  const write = (css: string, size: string): Style | undefined => keptBy("a", ruled(css, html(size)));
  expect(write("", 'width="70" height="20.5"')).toEqual({ width: "70px", height: "20.5px" });
  expect(write("", 'width="50%" height="9"')).toEqual({ width: "50%", height: "9px" });
  expect(write("#a{width:40px}", 'width="70" height="20"')).toEqual({ width: "40px", height: "20px" });
  expect(write("", 'width="70" height="20" style="width:30px"')).toEqual({ width: "30px", height: "20px" });
});

test("[DECK-3] a width that is no number is refused where it stands", () => {
  expect(refused('<section><img src="file:dusk" alt="" width="a5" height="20"></section>')).toEqual([expect.stringContaining('line 1, column 38, <img>: width is "a5", and takes px or %')]);
});

test.for(["th", "td"])("[DECK-3] the width of a <%s> is kept on the cell", (tag) => {
  expect(contentOf("a", `<section><table id="a"><tr><${tag} width="70">x</${tag}></tr></table></section>`)).toMatchObject({ rows: [[{ style: { width: "70px" } }]] });
});

test("[DECK-3] a drawing in a line of words is a box, like a picture", () => {
  expect(refused('<section><p>a <svg viewBox="0 0 1 1"><path d="M0 0"/></svg> b</p></section>')).toEqual([expect.stringContaining("line 1, column 15, <svg>:")]);
});

const marksIn = (tag: string, mark: string): string[] => accepted(`<section><${tag} style="list-style-type:${mark}"><li>a</li></${tag}></section>`).notices;

test.for([
  ["ul", "inherit"],
  ["ul", "unset"],
  ["ul", "initial"],
  ["ul", "revert"],
  ["ol", "revert"],
] as const)("[DECK-3] <%s> with list-style-type: %s has the mark of a browser, which needs no word", ([tag, mark]) => {
  expect(marksIn(tag, mark)).toEqual([]);
});

test.for(["inherit", "unset", "initial"])("[DECK-3] <ol> with list-style-type: %s has dots in CSS, and a notice says that it gets numbers", (mark) => {
  expect(marksIn("ol", mark)).toEqual(["list-style-type: disc is left out: a <ul> has dots and an <ol> has numbers."]);
});

const PASSED_ON: readonly [css: string, stored: Style][] = [
  ["letter-spacing:.1em", { "letter-spacing": "2px" }],
  ["letter-spacing:3px", { "letter-spacing": "3px" }],
  ["font-family:Totem", { "font-family": "Totem" }],
];

test.for(PASSED_ON)("[DECK-3] %s goes to the elements in one of 20px as what it is there", ([css, stored]) => {
  const [name = ""] = Object.keys(stored);
  expect(keptBy("a", `<section><div style="font-size:20px;${css}"><p id="a" style="font-size:40px;${name}:inherit">x</p></div></section>`)).toEqual({ "font-size": "40px", ...stored });
});

test.for(["grid", "inline-grid"])("[DECK-3] display: %s lays out what is in an element as a grid", (display) => {
  expect(keptBy("a", `<section><div id="a" style="display:${display};grid-template-columns:1fr 1fr"><p>x</p><p>y</p></div></section>`)).toMatchObject({ display: "grid" });
});
