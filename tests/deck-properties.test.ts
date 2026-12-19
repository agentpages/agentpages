import { ELEMENT_KINDS, elementFault, type ElementKind, faultMessage, holdsElements, isStyleName, type PropertyFault, slideFault, STYLE_CLASS, styleFault, STYLES, THEMED_KINDS, TOKEN, TOKEN_NAME } from "@agentpages/deck";
import { expect, test } from "vitest";

/** The values of a list that a property does not take. */
const refusedBy = (check: (value: unknown) => unknown, values: readonly unknown[]): unknown[] => values.filter((value) => check(value) !== undefined);

const LENGTHS = { legal: ["0px", "24px", "1.5px", "999999.123px"], illegal: ["24", "024px", "1.2345px", "1000000px", "-1px", "24px ", " 24px", "1em", "50%", ".5px", "1.px", 24, null] };
const SHARES = { legal: ["24px", "50%", "0.5%"], illegal: ["-1%", "auto", "50"] };
const OFFSETS = { legal: ["auto", "-24px", "-50%", "24px"], illegal: ["fit-content", "auto auto", "--1px"] };
const MARGINS = { legal: ["auto", "-24px", "24px"], illegal: ["50%", "fit-content"] };
const EXTENTS = { legal: ["auto", "fit-content", "480px", "50%"], illegal: ["-480px", "none", "min-content"] };
const EDGES = { legal: ["none", "2px solid #1a7fc2", "0px dashed var(--ink)", "1.5px dotted transparent"], illegal: ["2px solid", "2px double #1a7fc2", "-2px solid #1a7fc2", "solid 2px #1a7fc2", "none none"] };
const COLOURS = { legal: ["#1a7fc2", "#1a7fc280", "var(--accent-2)", "transparent"], illegal: ["#1A7FC2", "#fff", "#1a7fc28", "red", "rgba(0,0,0,0.5)", "var(accent)", "var(--a b)", "var(--)", `var(--${"a".repeat(65)})`] };
const ACROSS = { legal: ["normal", "flex-start", "center", "flex-end", "stretch", "baseline", "start", "end"], illegal: ["middle", "left", ""] };
const LAYER = "linear-gradient(#1a7fc2, #0d2f3a)";

const VALUES: Record<string, { legal: unknown[]; illegal: unknown[] }> = {
  position: { legal: ["relative", "absolute"], illegal: ["static", "fixed", "relative absolute", "Absolute", null] },
  left: OFFSETS,
  top: OFFSETS,
  right: OFFSETS,
  bottom: OFFSETS,
  "z-index": { legal: ["auto", "0", "2", "-1", "9999"], illegal: ["1.5", "01", "-0", "10000", 2] },
  width: EXTENTS,
  height: EXTENTS,
  "max-width": { legal: ["none", "960px", "50%"], illegal: ["auto", "-1px"] },
  "min-height": { legal: ["0px", "960px", "50%"], illegal: ["auto", "none", "-1px"] },
  "margin-top": MARGINS,
  "margin-right": MARGINS,
  "margin-bottom": MARGINS,
  "margin-left": MARGINS,
  "padding-top": LENGTHS,
  "padding-right": LENGTHS,
  "padding-bottom": LENGTHS,
  "padding-left": LENGTHS,
  display: { legal: ["block", "flex", "grid"], illegal: ["inline", "none"] },
  "flex-direction": { legal: ["row", "column", "row-reverse", "column-reverse"], illegal: ["columns"] },
  "row-gap": LENGTHS,
  "column-gap": LENGTHS,
  "justify-content": { legal: ["normal", "flex-start", "center", "flex-end", "space-between", "space-around", "space-evenly", "start", "end"], illegal: ["stretch"] },
  "align-items": ACROSS,
  "align-self": { legal: [...ACROSS.legal, "auto"], illegal: ["middle"] },
  "flex-grow": { legal: ["0", "1", "2.5"], illegal: ["-1", "1px", 1] },
  "flex-shrink": { legal: ["0", "1"], illegal: ["-1"] },
  "flex-basis": EXTENTS,
  "grid-template-columns": {
    legal: ["none", "1fr", "2fr 1fr", "240px 50% auto min-content max-content", "minmax(240px, 1fr) 1fr", "minmax(auto, max-content)", "repeat(3, 1fr)", "repeat(2, 1fr auto) 24px", "24px repeat(12, 1fr)"],
    illegal: ["1fr none", "repeat(0, 1fr)", "repeat(auto-fit, 1fr)", "minmax(1fr, 240px)", "1fr  1fr", "", Array.from({ length: 200 }, () => "1fr").join(" ").concat(" x")],
  },
  "grid-column": { legal: ["span 2", "1 / 3", "2", "1 / -1", "auto / span 2", "auto", "12 / span 12"], illegal: ["span 0", "0", "1/3", "1 / 2 / 3"] },
  "vertical-align": { legal: ["baseline", "top", "middle", "bottom"], illegal: ["center"] },
  background: {
    legal: [
      ...COLOURS.legal,
      LAYER,
      "linear-gradient(90deg, #1a7fc2, #0d2f3a 60%)",
      "linear-gradient(-12.5deg, #1a7fc2 0px 24px, transparent 24px)",
      "linear-gradient(to top left, #1a7fc2, var(--ink))",
      "linear-gradient(to right, #1a7fc2, var(--ink), #ffffff)",
      "radial-gradient(#1a7fc2, #0d2f3a)",
      "radial-gradient(circle, #1a7fc2, #0d2f3a)",
      "radial-gradient(circle at 50% 0%, #1a7fc2, #0d2f3a)",
      "radial-gradient(ellipse farthest-corner at -10px 0%, #1a7fc2, #0d2f3a)",
      "radial-gradient(circle closest-side, #1a7fc2, #0d2f3a)",
      "radial-gradient(circle 240px at 10% 10%, #1a7fc2, #0d2f3a)",
      "radial-gradient(ellipse 50% 24px, #1a7fc2, #0d2f3a)",
      "radial-gradient(at 50% 50%, #1a7fc2, #0d2f3a)",
      `${LAYER} 0px 50%`,
      `${LAYER} 0px 0px / 48px 48px`,
      `${LAYER} 0px 0px / auto 50% no-repeat, ${LAYER} no-repeat, #ffffff`,
      Array.from({ length: 8 }, () => LAYER).join(", "),
    ],
    illegal: [
      "url(file:f1)",
      "linear-gradient(#1a7fc2)",
      "linear-gradient(#1a7fc2, #0d2f3a",
      "linear-gradient(0.25turn, #1a7fc2, #0d2f3a)",
      "linear-gradient(to left top, #1a7fc2, #0d2f3a)",
      "radial-gradient(square, #1a7fc2, #0d2f3a)",
      "conic-gradient(#1a7fc2, #0d2f3a)",
      `${LAYER} 0px`,
      `${LAYER} / 48px 48px`,
      `${LAYER} 0px 0px / 48px`,
      `#ffffff, ${LAYER}`,
      `${LAYER}, #ffffff, #ffffff`,
      Array.from({ length: 9 }, () => LAYER).join(", "),
    ],
  },
  "border-top": EDGES,
  "border-right": EDGES,
  "border-bottom": EDGES,
  "border-left": EDGES,
  "border-top-left-radius": SHARES,
  "border-top-right-radius": SHARES,
  "border-bottom-right-radius": SHARES,
  "border-bottom-left-radius": SHARES,
  "box-shadow": { legal: ["none", "0px 8px #00000040", "-4px -8px 24px #00000040", "0px 8px 24px -4px var(--ink)"], illegal: ["0px #000000", "0px 8px -24px #000000", "inset 0px 8px #000000", "0px 8px #000000, 0px 9px #000000"] },
  opacity: { legal: ["0", "1", "0.5", "0.125"], illegal: ["1.5", "-0.5", ".5", "50%", 0.5] },
  filter: { legal: ["none", "blur(8px)"], illegal: ["blur(-8px)", "blur(8)", "grayscale(1)"] },
  transform: { legal: ["none", "rotate(12deg)", "rotate(-12.5deg)"], illegal: ["rotate(12)", "scale(2)", "rotate(12deg) scale(2)"] },
  "object-fit": { legal: ["fill", "cover", "contain"], illegal: ["none"] },
  "object-position": { legal: ["50% 0%", "-24px 100%"], illegal: ["50%", "center top"] },
  "mix-blend-mode": { legal: ["normal", "multiply", "screen", "overlay", "darken", "lighten", "color-dodge", "soft-light", "difference"], illegal: ["hue"] },
  color: COLOURS,
  "font-family": { legal: ["var(--head)", "Futura", '"Gill Sans", "Söhne", sans-serif', "Courier New, monospace"], illegal: ["", "Futura;", "Futura,serif", '"Gill', "var(--head), serif", "url(x)", "var(--)", Array.from({ length: 9 }, () => "serif").join(", ")] },
  "font-size": LENGTHS,
  "font-weight": { legal: ["100", "200", "300", "400", "500", "600", "700", "800", "900"], illegal: ["bold", "450", 400] },
  "font-style": { legal: ["normal", "italic"], illegal: ["oblique"] },
  "font-variant-numeric": { legal: ["normal", "tabular-nums", "lining-nums", "oldstyle-nums"], illegal: ["ordinal"] },
  "line-height": { legal: ["normal", "1.2", "48px"], illegal: ["120%", "-1"] },
  "letter-spacing": { legal: ["0px", "-1.5px", "0.08em", "-0.02em"], illegal: ["normal", "5%"] },
  "text-align": { legal: ["start", "end", "left", "center", "right", "justify"], illegal: ["middle"] },
  "text-transform": { legal: ["none", "uppercase", "lowercase", "capitalize"], illegal: ["upper"] },
  "text-shadow": { legal: ["none", "0px 2px 4px #00000040", "-1px -2px 0px var(--ink)"], illegal: ["0px 2px #000000", "0px 2px -4px #000000", "0px 2px 4px 1px #000000", "0px 2px 4px"] },
  "text-decoration": { legal: ["none", "underline", "line-through"], illegal: ["overline"] },
  "text-decoration-color": COLOURS,
  "text-decoration-thickness": { legal: ["auto", "4px"], illegal: ["-4px", "thick"] },
  "white-space": { legal: ["normal", "nowrap", "pre", "pre-wrap"], illegal: ["pre-line"] },
  "text-wrap": { legal: ["wrap", "balance"], illegal: ["pretty", "nowrap"] },
  "writing-mode": { legal: ["horizontal-tb", "vertical-rl", "vertical-lr"], illegal: ["sideways-rl"] },
};

test("[DECK-21] a look has the properties of the table and no shorthand, and each takes the one form of its values", () => {
  const taken = Object.entries(VALUES).map(([name, { legal, illegal }]) => [name, refusedBy((value) => styleFault(name, value), legal), refusedBy((value) => styleFault(name, value), illegal).length]);

  expect(Object.keys(STYLES)).toStrictEqual(Object.keys(VALUES));
  expect(taken).toStrictEqual(Object.entries(VALUES).map(([name, { illegal }]) => [name, [], illegal.length]));
  expect([isStyleName("font-size"), isStyleName("padding"), isStyleName("toString")]).toStrictEqual([true, false, false]);
});

const messageIn = (fault: PropertyFault | undefined): string => (fault === undefined ? "none" : faultMessage(fault));

const messageOf = (name: string, value: unknown): string => messageIn(styleFault(name, value));

test("[DECK-21] a refusal says what was written and what may be, and for a name that is none the names that are near it", () => {
  expect(styleFault("font-size", "big")).toStrictEqual({ code: "style_value", property: "font-size", received: '"big"', allowed: "px, such as 24px" });
  expect(messageOf("font-size", "big")).toBe('font-size is "big", and takes px, such as 24px.');
  expect(messageOf("display", "none")).toBe('display is "none", and takes block, flex, grid.');
  expect(messageOf("padding", "24px")).toBe("There is no padding here. There are: padding-top, padding-right, padding-bottom, padding-left.");
  expect(styleFault("clip-path", "circle()")).toStrictEqual({ code: "style_unknown", property: "clip-path", received: '"circle()"', allowed: Object.keys(STYLES).join(", ") });
});

const COLOUR_WORDS = "a hex colour in lowercase such as #1a7fc2, or #1a7fc280 when it is half clear, transparent, or a colour of the theme such as var(--accent)";

const WORDS: Record<string, string> = {
  left: "px or %, which may be negative, such as -24px or 50%, or auto",
  "z-index": "a whole number such as 2, or auto",
  width: "px or %, such as 480px or 50%, fit-content or auto",
  "max-width": "px or %, such as 960px or 50%, or none",
  "margin-top": "px, which may be negative, such as -24px, or auto",
  "padding-top": "px, such as 24px",
  "text-shadow": "one shadow: right, down, blur and a colour, such as 0px 2px 4px #00000040, or none",
  "flex-grow": "a number from 0, such as 1",
  "grid-template-columns": "up to 24 columns, each fr, px, %, auto, min-content, max-content, minmax() or repeat(), such as 2fr 1fr or repeat(3, 1fr), or none",
  "grid-column": "span 2, or the lines it is between, such as 1 / 3",
  background: `${COLOUR_WORDS}, or up to 8 gradients with a place and a size, such as linear-gradient(90deg, #1a7fc2, #0d2f3a 60%) 0px 0px / 48px 48px, and then a colour`,
  "border-top": "a width, solid, dashed or dotted, and a colour, such as 2px solid #1a7fc2, or none",
  "border-top-left-radius": "px or %, such as 24px or 50%",
  "box-shadow": "one shadow: right, down, blur, spread and a colour, such as 0px 8px 24px 0px #00000040, or none",
  opacity: "a number from 0 to 1, such as 0.5",
  filter: "blur(8px) or none",
  transform: "rotate(12deg) or none",
  "object-position": "two of px or %, across and down, such as 50% 0%",
  color: COLOUR_WORDS,
  "font-family": 'a font of the theme such as var(--head), or up to 8 names of fonts such as "Gill Sans", sans-serif',
  "line-height": "a number such as 1.2, px or normal",
  "letter-spacing": "px or em, which may be negative, such as 0.08em",
  "text-decoration-thickness": "px, such as 4px, or auto",
};

test("[DECK-21] what a property takes is said with a value that it takes", () => {
  expect(Object.keys(WORDS).map((name) => [name, styleFault(name, "?")?.allowed])).toStrictEqual(Object.entries(WORDS));
});

const receivedOf = (value: unknown): string | undefined => styleFault("opacity", value)?.received;

test("[THING-10] a refusal shows whatever a client sent, cut when it is long or deep", () => {
  const values = [0.5, true, null, undefined, 10n, { a: 1, b: { c: 2 }, d: null }, ["a", ["b"], 10n], "x".repeat(79)];
  const shown = ["0.5", "true", "null", '"undefined"', '"10"', '{"a":1,"b":"…","d":null}', '["a","…","10"]', `"${"x".repeat(79)}…`];

  expect(values.map(receivedOf)).toStrictEqual(shown);
  expect(receivedOf("x".repeat(78))).toBe(`"${"x".repeat(78)}"`);
});

const UUID = "3f2b8c1e-0d4a-4b7e-9c55-1a2b3c4d5e6f";
const END = { legal: [{ element: "k3f9a", side: "left" }, { element: "k3f9a" }, { x: 640, y: -32.5 }], illegal: [{}, { element: "k3 f9a" }, { element: 1 }, { element: "k3f9a", side: "middle" }, { element: "k3f9a", side: "left", x: 1 }, { x: 1 }, { x: 1, y: "2" }, { x: "1", y: 2 }, { x: 1, y: 2, z: 3 }, { x: Infinity, y: 2 }, "k3f9a.left", null, undefined, [1, 2]] };
const FLAGS = { legal: [true, false], illegal: ["true", 1, null] };
const FILES = { legal: ["f1", "a_B-9"], illegal: ["", "file:f1", 1] };
const CUTS = { legal: ["0%", "12.5%", "99%"], illegal: ["100%", "-1%", "12px", "012%"] };
const NAMES = { legal: ["month", "x".repeat(255)], illegal: ["", "x".repeat(256), 1] };

const ATTRIBUTES: Record<string, { legal: unknown[]; illegal: unknown[] }> = {
  tag: { legal: ["h1", "h2", "h3", "p", "ul", "ol", "pre", "table"], illegal: ["h4", "div"] },
  file: FILES,
  poster: FILES,
  "crop-top": CUTS,
  "crop-right": CUTS,
  "crop-bottom": CUTS,
  "crop-left": CUTS,
  sound: FLAGS,
  loop: FLAGS,
  start: { legal: ["click", "auto"], illegal: ["hover"] },
  shape: { legal: ["rect", "rounded", "ellipse", "diamond", "triangle", "arrow", "star", "callout"], illegal: ["circle"] },
  from: END,
  to: END,
  route: { legal: ["straight", "elbow", "curve"], illegal: ["bent"] },
  head: { legal: ["none", "start", "end", "both"], illegal: ["arrow"] },
  mark: { legal: ["bar", "line", "area", "point"], illegal: ["pie"] },
  x: NAMES,
  y: { legal: [["sales"], ["sales", "cost"], Array.from({ length: 32 }, () => "a")], illegal: [[], "sales", ["sales", ""], Array.from({ length: 33 }, () => "a")] },
  title: NAMES,
  stacked: FLAGS,
  range: { legal: [[0, 100], [-1.5, 0]], illegal: [[0], [0, 0], [100, 0], [0, 1, 2], ["0", "100"], [0, Infinity], 5] },
  colors: { legal: [["#1a7fc2", "var(--accent)"]], illegal: [["red"], []] },
  labels: FLAGS,
  axis: FLAGS,
  unit: { legal: [["£", "M"], ["", "%"], ["x".repeat(16), ""]], illegal: [["£"], "£", ["£", 1], ["£", ["M"]], ["£", "M", ""], ["x".repeat(17), ""]] },
  highlight: NAMES,
  page: { legal: [UUID], illegal: [UUID.toUpperCase(), "p1"] },
  alt: { legal: ["", "The team at work", "x".repeat(1024)], illegal: ["x".repeat(1025), null] },
  step: { legal: [1, 99], illegal: [0, 100, 1.5, "1"] },
  enter: { legal: ["fade", "rise", "pop"], illegal: ["spin"] },
  locked: FLAGS,
  lang: { legal: ["en", "pt-BR", "zh-Hant-TW"], illegal: ["e", "en_GB", "", "en-"] },
  dir: { legal: ["ltr", "rtl", "auto"], illegal: ["left"] },
};

const OF_ALL = ["step", "enter", "locked", "lang", "dir"];

const OF_KIND: Record<ElementKind, string> = {
  text: "tag",
  group: "",
  picture: "file alt crop-top crop-right crop-bottom crop-left",
  video: "file poster alt sound loop start",
  shape: "shape alt",
  line: "from to route head alt",
  chart: "mark x y title stacked range colors labels axis unit highlight alt",
  drawing: "alt",
  frame: "page alt",
};

test("[DECK-24] an element has the attributes of its kind and those that every element has, and no others", () => {
  const had = ELEMENT_KINDS.map((kind) => [kind, Object.keys(ATTRIBUTES).filter((name) => elementFault(kind, [name, ATTRIBUTES[name]?.legal[0]]) === undefined)]);

  expect(had).toStrictEqual(Object.entries(OF_KIND).map(([kind, names]) => [kind, Object.keys(ATTRIBUTES).filter((name) => [...names.split(" "), ...OF_ALL].includes(name))]));
  expect(elementFault("text", ["file", "f1"])).toStrictEqual({ code: "attribute_unknown", property: "file", received: '"f1"', allowed: ["tag", ...OF_ALL].join(", ") });
  expect(messageIn(elementFault("group", ["file", "f1"]))).toBe("There is no file here. There are: step, enter, locked, lang, dir.");
  expect(ELEMENT_KINDS.filter(holdsElements)).toStrictEqual(["group", "shape"]);
});

const kindWith = (name: string): ElementKind => ELEMENT_KINDS.find((kind) => OF_KIND[kind].split(" ").includes(name)) ?? "group";

const checkOf = (name: string) => (value: unknown): unknown => elementFault(kindWith(name), [name, value]);

const allowedOf = (name: string): string | undefined => elementFault(kindWith(name), [name, null])?.allowed;

test("[DECK-24] an attribute takes the values of its row and no others", () => {
  const taken = Object.entries(ATTRIBUTES).map(([name, { legal, illegal }]) => [name, refusedBy(checkOf(name), legal), refusedBy(checkOf(name), illegal).length]);

  expect(taken).toStrictEqual(Object.entries(ATTRIBUTES).map(([name, { illegal }]) => [name, [], illegal.length]));
});

test("[DECK-24] a refusal of an attribute says what it takes, with a value where that helps", () => {
  expect(elementFault("shape", ["shape", "circle"])?.code).toBe("attribute_value");
  expect(["tag", "file", "crop-top", "sound", "from", "x", "y", "range", "unit", "page", "alt", "step", "lang"].map(allowedOf)).toStrictEqual([
    "h1, h2, h3, p, ul, ol, pre, table",
    "the id of a file of the page",
    "a share of the picture below 100%, such as 12.5%",
    "true, false",
    'an element and the side to keep to, if any, such as {"element":"k3f9a","side":"left"}, or a point such as {"x":640,"y":320}',
    "1 to 255 characters",
    "a list of 1 to 32, each 1 to 255 characters",
    "the lowest and the highest number shown, such as [0,100]",
    'what stands before and after a number, such as ["£","M"], each at most 16 letters',
    "the pageId of a page, such as 3f2b8c1e-0d4a-4b7e-9c55-1a2b3c4d5e6f",
    "at most 1024 characters that say what it shows",
    "a whole number from 1 to 99",
    "a language such as en or pt-BR",
  ]);
});

test("[DECK-24] a slide has a transition, a language and a direction", () => {
  const legal: [string, unknown][] = [["transition", "none"], ["transition", "fade"], ["transition", "push"], ["transition", "move"], ["lang", "en"], ["dir", "rtl"]];

  expect(legal.filter(([name, value]) => slideFault(name, value) !== undefined)).toStrictEqual([]);
  expect([slideFault("transition", "spin"), slideFault("step", 1)].map((fault) => fault?.allowed)).toStrictEqual(["none, fade, push, move", "transition, lang, dir"]);
});

const takes = ({ allows }: { allows: (value: unknown) => boolean }, values: unknown[]): boolean[] => values.map(allows);

test("[DECK-22] a name of the theme is a colour or a font, and names fit in CSS", () => {
  expect(takes(TOKEN, [{ color: "#1a7fc2" }, { color: "#1a7fc280" }, { font: "Futura, sans-serif" }])).toStrictEqual([true, true, true]);
  expect(takes(TOKEN, [{ color: "var(--ink)" }, { color: "#1a7fc2", font: "Futura" }, { font: "var(--head)" }, { size: "24px" }, { font: 1 }, {}, null, undefined, "#1a7fc2"])).toStrictEqual([false, false, false, false, false, false, false, false, false]);
  expect(TOKEN.allowed).toBe('{"color": …} with a hex colour in lowercase such as #1a7fc2, or #1a7fc280 when it is half clear, or {"font": …} with up to 8 names of fonts such as "Gill Sans", sans-serif');
  expect(takes(TOKEN_NAME, ["ink", "2-deep", "a".repeat(64), "", "a b", "a".repeat(65), 1])).toStrictEqual([true, true, true, false, false, false, false]);
  expect(takes(STYLE_CLASS, ["stat-b", "_x", "a".repeat(64)])).toStrictEqual([true, true, true]);
  expect(takes(STYLE_CLASS, ["2col", "", "a b", "-a", "a".repeat(65)])).toStrictEqual([false, false, false, false, false]);
  expect([TOKEN_NAME.allowed, STYLE_CLASS.allowed]).toStrictEqual(["1 to 64 letters, digits, _ and -", "a letter or _, and then up to 63 letters, digits, _ and -"]);
  expect(THEMED_KINDS).toStrictEqual(["slide", "h1", "h2", "h3", "p", "ul", "ol", "pre", "table", "th", "td", "picture", "video", "shape", "line", "chart", "drawing", "frame"]);
});
