import type { LayoutFinding } from "@agentpages/protocol";

/** A slide, and the kinds of what looks wrong on it. */
export interface LayoutCase {
  name: string;
  html: string;
  finds: string[];
}

interface Spot {
  at: [left: number, top: number, width: number, height: number];
  look?: string;
}

const styled = ({ at: [left, top, width, height], look = "" }: Spot): string =>
  `style="position:absolute;left:${left}px;top:${top}px;width:${width}px;height:${height}px;${look}"`;

export const words = (text: string, spot: Spot): string => `<p ${styled({ ...spot, look: `font-size:32px;color:#111111;${spot.look ?? ""}` })}>${text}</p>`;

const fill = (spot: Spot): string => `<div ${styled({ ...spot, look: `background-color:#dddddd;${spot.look ?? ""}` })}></div>`;

export const group = (spot: Spot, html: string): string => `<div ${styled(spot)}>${html}</div>`;

export const photo = (spot: Spot, alt = "Dusk"): string => `<img src="file:dusk" alt="${alt}" ${styled(spot)}>`;

/** Two figures of one digit each, the second of which begins this far right of the first. */
const digits = (offset: number, look = ""): string => [100, 100 + offset].map((left, at) => words(String(at + 1), { at: [left, 100, 90, 200], look: `font-size:160px;font-family:'Courier New',monospace;${look}` })).join("");

const drawing = (inside: string): string => `<svg viewBox="0 0 400 100" ${styled({ at: [90, 90, 500, 125] })}>${inside}</svg>`;

/** Words in a drawing that says it is this wide, and is shown 400 px wide. */
const drawnWords = (text: string, { wide, look }: { wide: number; look: string }): string => `<svg viewBox="0 0 ${wide} ${wide / 4}" ${styled({ at: [100, 100, 400, 100], look })}><defs><linearGradient id="g"><stop offset="0" stop-color="#eeeeee"/></linearGradient></defs><text y="20">${text}</text></svg>`;

/** Words in the middle of a fill of the same box. */
const wordsOn = (look: string, color = "#111111"): string => fill({ at: [90, 90, 500, 80], look }) + words("Some words", { at: [100, 100, 400, 60], look: `color:${color}` });

/** Each shape that a drawing may have, over all of it. */
const SHAPES = [
  `<rect width="400" height="100"/>`,
  `<circle cx="200" cy="50" r="300"/>`,
  `<ellipse cx="200" cy="50" rx="300" ry="300"/>`,
  `<path d="M0 0H400V100H0Z"/>`,
  `<polygon points="0,0 400,0 400,100 0,100"/>`,
  `<polyline points="0,0 400,0 400,100 0,100"/>`,
];

const LONG = "Far too many words for a box that is this low and this narrow. ".repeat(3);

const CSV = `\n{"mark":"bar","x":"name","y":["a"]}\n\nname,a\nx,1\ny,2\n`;

const FAULTS: LayoutCase[] = [
  { name: "words past the right edge", html: words("Badge off the right edge", { at: [1700, 900, 400, 60] }), finds: ["off_canvas"] },
  { name: "words over the top edge", html: words("Badge", { at: [100, -30, 400, 60] }), finds: ["off_canvas"] },
  { name: "words at the left edge", html: words("Title", { at: [0, 100, 400, 60] }), finds: ["near_edge"] },
  { name: "a picture that nobody sees", html: photo({ at: [-500, 100, 400, 300] }), finds: ["off_canvas"] },
  { name: "a box that nobody sees", html: fill({ at: [100, 1080, 400, 300] }), finds: ["off_canvas"] },
  { name: "a chart that is cut", html: `<chart ${styled({ at: [1500, 100, 600, 400], look: "font-size:24px" })}>${CSV}</chart>`, finds: ["off_canvas"] },
  { name: "more words than a card has room for", html: words(LONG, { at: [100, 100, 400, 60], look: "background-color:#eeeeee" }), finds: ["overflow"] },
  { name: "more words than a box has room for that nobody sees", html: words(LONG, { at: [100, 100, 400, 60] }), finds: ["overflow"] },
  { name: "a box larger than the one it is in", html: group({ at: [100, 100, 300, 100], look: "background-color:#eeeeee" }, `<div style="width:500px;height:50px;background-color:#cccccc"></div>`), finds: ["overflow"] },
  { name: "pale words that are off the slide", html: words("Pale", { at: [1950, 100, 400, 60], look: "color:#bbbbbb" }), finds: ["off_canvas"] },
  { name: "words that run over the bottom edge", html: words(LONG, { at: [100, 1000, 400, 600] }), finds: ["off_canvas"] },
  { name: "words on their side over the bottom edge", html: words("Words on their side", { at: [900, 1040, 400, 60], look: "transform:rotate(90deg)" }), finds: ["off_canvas"] },
  { name: "a video that nobody sees", html: `<video src="file:dusk" ${styled({ at: [-500, 100, 400, 300] })}></video>`, finds: ["off_canvas"] },
  { name: "a drawing that nobody sees", html: `<svg viewBox="0 0 10 10" ${styled({ at: [100, -300, 200, 200] })}><rect width="10" height="10"/></svg>`, finds: ["off_canvas"] },
  { name: "a card that nobody sees, told once", html: group({ at: [-500, 100, 400, 300], look: "background-color:#eeeeee" }, `<div style="width:50px;height:50px;background-color:#cccccc"></div>`), finds: ["off_canvas"] },
  { name: "a huge word that is cut and not faint", html: words("NO", { at: [-100, 100, 1200, 700], look: "font-size:600px" }), finds: ["off_canvas"] },
  { name: "a box larger than the shape it is in", html: `<shape kind="rect" ${styled({ at: [100, 100, 300, 100], look: "background-color:#eeeeee" })}><div style="width:500px;height:50px;background-color:#cccccc"></div></shape>`, finds: ["overflow"] },
  { name: "more words than a border has room for", html: words("Word", { at: [100, 100, 200, 22], look: "line-height:1.2;border-top:2px solid #111111;padding-top:9px" }), finds: ["overflow"] },
  { name: "words on words", html: words("Some words", { at: [100, 100, 400, 60] }) + words("Other words", { at: [110, 110, 400, 60] }), finds: ["overlap"] },
  { name: "words under a fill", html: words("Some words", { at: [100, 100, 400, 60] }) + fill({ at: [90, 90, 500, 80] }), finds: ["overlap"] },
  { name: "words between two fills, under one of them", html: fill({ at: [90, 90, 500, 80], look: "background-color:#ffffff" }) + words("Some words", { at: [100, 100, 400, 60] }) + fill({ at: [90, 90, 500, 80] }), finds: ["overlap"] },
  { name: "words under a picture", html: words("Some words", { at: [100, 100, 400, 60] }) + photo({ at: [90, 90, 500, 80] }), finds: ["overlap"] },
  { name: "figures that read as one", html: digits(100), finds: ["touching"] },
  { name: "pale words on white", html: words("Pale", { at: [100, 100, 400, 60], look: "color:#808080" }), finds: ["contrast"] },
  { name: "pale words on a fill", html: fill({ at: [90, 90, 500, 80], look: "background-color:#336699" }) + words("Pale", { at: [100, 100, 400, 60] }), finds: ["contrast"] },
  { name: "large words that are paler than large words may be", html: words("Pale", { at: [100, 100, 400, 80], look: "font-size:44px;color:#999999" }), finds: ["contrast"] },
  { name: "a shape that nobody sees", html: `<shape kind="triangle" ${styled({ at: [-500, 100, 300, 200], look: "background-color:#dddddd" })}></shape>`, finds: ["off_canvas"] },
  { name: "a gradient that nobody sees", html: group({ at: [-500, 100, 300, 200], look: "background:linear-gradient(#111111,rgba(0,0,0,0))" }, ""), finds: ["off_canvas"] },
  { name: "words in a drawing shown at half its size", html: drawnWords("Small", { wide: 800, look: "font-size:40px" }), finds: ["small_text"] },
  { name: "dark words on one dark gradient", html: wordsOn("background:linear-gradient(#111111,#222222) 0 0/auto auto no-repeat"), finds: ["contrast"] },
  { name: "pale words on an outline", html: drawing(`<rect width="400" height="100" fill="none"/>`) + words("Pale", { at: [100, 100, 400, 60], look: "color:#bbbbbb" }), finds: ["contrast"] },
  { name: "words that are half clear", html: words("Pale", { at: [100, 100, 400, 60], look: "opacity:0.4" }), finds: ["contrast"] },
  { name: "words that stand out from no colour of a gradient", html: fill({ at: [90, 90, 500, 80], look: "background-image:linear-gradient(90deg,#222222,#333333)" }) + words("Dark", { at: [100, 100, 400, 60] }), finds: ["contrast"] },
  { name: "words that are too small", html: words("Tiny", { at: [100, 100, 400, 60], look: "font-size:23px" }), finds: ["small_text"] },
  { name: "a table with no words", html: `<table ${styled({ at: [100, 100, 400, 60] })}><tr><td>&nbsp;</td></tr></table>`, finds: ["empty"] },
  { name: "a text with no words", html: words("&nbsp;", { at: [100, 100, 400, 60] }), finds: ["empty"] },
];

const EMPTY: LayoutCase[] = [["h1", ""], ["h2", ""], ["h3", ""], ["pre", ""], ["ul", "li"], ["ol", "li"]].map(([tag = "", item = ""]) => ({
  name: `an empty ${tag}`,
  html: `<${tag} ${styled({ at: [100, 100, 400, 60] })}>${item === "" ? "&nbsp;" : `<${item}>&nbsp;</${item}>`}</${tag}>`,
  finds: ["empty"],
}));

const ON_SHAPES: LayoutCase[] = SHAPES.map((shape) => ({ name: `dark words on ${shape}`, html: drawing(shape) + words("Dark", { at: [100, 100, 400, 60] }), finds: ["contrast"] }));

const MEANT: LayoutCase[] = [
  { name: "huge words at the edge", html: words("ONE", { at: [0, 100, 900, 200], look: "font-size:150px" }), finds: [] },
  { name: "words that are 16 px from the edge", html: words("Title", { at: [16, 100, 400, 60] }), finds: [] },
  { name: "words on a picture", html: photo({ at: [0, 0, 1920, 1080] }) + words("Over the photo", { at: [100, 100, 400, 60], look: "color:#eeeeee" }), finds: [] },
  { name: "a label on a shape", html: `<shape kind="ellipse" ${styled({ at: [90, 90, 500, 200], look: "background-color:#dddddd" })}></shape>${words("Label", { at: [200, 150, 200, 60] })}`, finds: [] },
  { name: "words in a card", html: group({ at: [90, 90, 500, 200], look: "background-color:#dddddd" }, `<p style="width:400px;height:50px;font-size:32px;color:#111111">In the card</p>`), finds: [] },
  { name: "a background past every edge", html: fill({ at: [-20, -20, 1960, 1120] }), finds: [] },
  { name: "a picture that bleeds off the slide", html: photo({ at: [1700, 900, 400, 300] }), finds: [] },
  { name: "a label whose fill goes past the edge and whose words do not", html: words("Tab", { at: [-20, 100, 200, 60], look: "padding-left:40px;background-color:#eeeeee" }), finds: [] },
  { name: "a picture pinned half out of its card", html: group({ at: [100, 100, 300, 200], look: "background-color:#eeeeee" }, photo({ at: [200, -50, 200, 100] })), finds: [] },
  { name: "a card with a box in it that is pinned half out of another card", html: group({ at: [100, 100, 300, 200], look: "background-color:#eeeeee" }, group({ at: [200, 50, 200, 100], look: "background-color:#dddddd" }, `<div style="width:150px;height:50px;background-color:#cccccc"></div>`)), finds: [] },
  { name: "a box that a margin pulls out of its card", html: group({ at: [100, 100, 300, 200], look: "background-color:#eeeeee" }, `<div style="margin-left:-20px;width:100px;height:50px;background-color:#cccccc"></div>`), finds: [] },
  { name: "large words that are as pale as large words may be", html: words("Pale", { at: [100, 100, 400, 80], look: "font-size:44px;color:#808080" }), finds: [] },
  { name: "words that stand out from a colour of a gradient", html: fill({ at: [90, 90, 500, 80], look: "background-image:linear-gradient(90deg,#222222,#eeeeee)" }) + words("Dark", { at: [100, 100, 400, 60] }), finds: [] },
  { name: "a huge faint word behind the others", html: words("NO", { at: [-100, -100, 1200, 700], look: "font-size:600px;color:#dddddd;opacity:0.5" }) + words("Over it", { at: [300, 300, 400, 60] }), finds: [] },
  { name: "words that blend with what is behind them", html: words("NO", { at: [100, 100, 400, 60], look: "color:#dddddd;mix-blend-mode:multiply" }), finds: [] },
  { name: "a word as faint and as large as one that is there to be looked at", html: words("NO", { at: [100, 100, 600, 200], look: "font-size:150px;color:#dddddd;opacity:0.5" }), finds: [] },
  { name: "huge words in a drawing that a gradient fills", html: drawnWords("NO", { wide: 400, look: "font-size:160px;fill:url(#g)" }), finds: [] },
  { name: "words in a drawing shown at twice its size", html: drawnWords("Large", { wide: 200, look: "font-size:16px" }), finds: [] },
  { name: "words on a chart that has no numbers yet", html: `<chart ${styled({ at: [100, 100, 600, 400], look: "font-size:24px" })}>\n{"mark":"bar","x":"name","y":["a"]}\n\nname,a\n</chart>${words("Some words", { at: [100, 100, 400, 60] })}`, finds: [] },
  { name: "words of the least size", html: words("Small", { at: [100, 100, 400, 60], look: "font-size:24px" }), finds: [] },
  { name: "words in a group that blends", html: group({ at: [0, 0, 600, 200], look: "mix-blend-mode:multiply" }, words("NO", { at: [100, 100, 400, 60], look: "color:#dddddd" })), finds: [] },
  { name: "small words in a group that blends", html: group({ at: [0, 0, 600, 200], look: "mix-blend-mode:multiply" }, words("NO", { at: [100, 100, 400, 60], look: "font-size:20px" })), finds: [] },
  { name: "a box that an offset moves out of its card", html: group({ at: [100, 100, 300, 200], look: "background-color:#eeeeee" }, `<div style="position:relative;left:250px;width:100px;height:50px;background-color:#cccccc"></div>`), finds: [] },
  { name: "a box that is moved out of its card", html: group({ at: [100, 100, 300, 200], look: "background-color:#eeeeee" }, `<div style="transform:rotate(90deg);width:320px;height:20px;background-color:#cccccc"></div>`), finds: [] },
  { name: "words that touch those under them by a hair", html: words("One", { at: [100, 100, 400, 40], look: "line-height:1.2" }) + words("Two", { at: [100, 120, 400, 40], look: "line-height:1.2" }), finds: [] },
  { name: "figures with a space between them", html: digits(140), finds: [] },
  { name: "figures close to each other that are turned", html: digits(104, "transform:rotate(3deg);"), finds: [] },
  { name: "a unit close to a large figure", html: words("4", { at: [100, 100, 100, 200], look: "font-size:160px;font-family:'Courier New',monospace" }) + words("k", { at: [215, 180, 60, 60], look: "font-size:44px" }), finds: [] },
  { name: "a small picture whose file is not there", html: photo({ at: [100, 100, 60, 30] }), finds: [] },
  { name: "a text that is only a border", html: words("&nbsp;", { at: [100, 100, 400, 60], look: "border-left:4px solid #111111" }), finds: [] },
  { name: "a box pinned to the corner of a smaller one", html: group({ at: [100, 100, 300, 200], look: "background-color:#eeeeee" }, fill({ at: [0, 0, 400, 100] })), finds: [] },
  { name: "a box that is turned", html: group({ at: [100, 100, 300, 100], look: "background-color:#eeeeee;transform:rotate(5deg)" }, `<div style="width:320px;height:50px;background-color:#cccccc"></div>`), finds: [] },
  { name: "words a little higher than a box that nobody sees", html: words("Word", { at: [100, 100, 200, 24], look: "line-height:1.2" }), finds: [] },
  { name: "two cards, the second of which holds more than the first has room for", html: group({ at: [100, 100, 300, 100], look: "background-color:#eeeeee" }, "") + group({ at: [500, 100, 600, 300], look: "background-color:#eeeeee" }, `<div style="width:500px;height:200px;background-color:#cccccc"></div>`), finds: [] },
  { name: "words in a drawing past its box", html: `<svg viewBox="0 0 40 60" ${styled({ at: [100, 100, 40, 60], look: "font-size:32px" })}><text y="40">Far past it</text></svg>`, finds: [] },
  { name: "pale words on a dark fill that is no larger than they are", html: fill({ at: [98, 98, 80, 46], look: "background-color:#111111" }) + words("Pale", { at: [100, 100, 400, 60], look: "color:#eeeeee" }), finds: [] },
  { name: "words under a veil that lets most of them be seen", html: words("Veiled", { at: [100, 100, 400, 60], look: "color:#555555" }) + fill({ at: [90, 90, 500, 80], look: "background-color:rgba(0,0,0,0.45)" }), finds: [] },
  { name: "words in a drawing that a gradient fills", html: `<svg viewBox="0 0 400 100" ${styled({ at: [100, 100, 400, 100], look: "font-size:40px" })}><defs><linearGradient id="g"><stop offset="0" stop-color="#eeeeee"/></linearGradient></defs><text y="50" style="fill:url(#g)">Filled</text></svg>`, finds: [] },
  { name: "pale words on a shape that a gradient fills", html: drawing(`<defs><linearGradient id="g"><stop offset="0" stop-color="#111111"/></linearGradient></defs><rect width="400" height="100" fill="url(#g)"/>`) + words("Pale", { at: [100, 100, 400, 60], look: "color:#bbbbbb" }), finds: [] },
  { name: "pale words on a video", html: `<video src="file:dusk" ${styled({ at: [90, 90, 500, 80] })}></video>${words("Pale", { at: [100, 100, 400, 60], look: "color:#bbbbbb" })}`, finds: [] },
  { name: "pale words on a symbol of a drawing", html: drawing(`<defs><symbol id="s" viewBox="0 0 4 1"><rect width="4" height="1"/></symbol></defs><use href="#s" width="400" height="100"/>`) + words("Pale", { at: [100, 100, 400, 60], look: "color:#bbbbbb" }), finds: [] },
  { name: "words on a fill that blends", html: wordsOn("background-color:#222222;mix-blend-mode:multiply"), finds: [] },
  { name: "words on a fill with a filter", html: wordsOn("background-color:#222222;filter:blur(8px)"), finds: [] },
  { name: "dark words on a dark gradient as wide as half the box", html: wordsOn("background:linear-gradient(#111111,#222222) 0 0/50% auto no-repeat"), finds: [] },
  { name: "dark words on a dark gradient as high as half the box", html: wordsOn("background:linear-gradient(#111111,#222222) 0 0/auto 50% no-repeat"), finds: [] },
  { name: "pale words on a dark gradient as wide as half the box", html: wordsOn("background:linear-gradient(#111111,#222222) 0 0/50% auto no-repeat", "#eeeeee"), finds: [] },
  { name: "words under a gradient that hides the end of them", html: words("Some words", { at: [100, 100, 400, 60] }) + fill({ at: [90, 90, 500, 80], look: "background:linear-gradient(90deg,rgba(0,0,0,0.1),rgba(0,0,0,0.9))" }), finds: [] },
  { name: "words under a fill that is half clear", html: words("Some words", { at: [100, 100, 400, 60] }) + fill({ at: [90, 90, 500, 80], look: "background-color:rgba(0,0,0,0.5)" }), finds: [] },
  { name: "a footnote", html: words(`Words<sup style="font-size:14px">1</sup>`, { at: [100, 100, 400, 60] }), finds: [] },
  { name: "a fill written as a text", html: words("&nbsp;", { at: [100, 100, 400, 60], look: "background-color:#eeeeee" }), finds: [] },
  { name: "words on two lines that are close to each other", html: words("One", { at: [100, 100, 400, 120], look: "font-size:100px" }) + words("Two", { at: [100, 185, 400, 120], look: "font-size:100px" }), finds: [] },
];

/** Every fault, and everything that looks like one and is meant to be so. Each list is a deck, with a slide for each case. */
export const caseDecks: { about: string; cases: LayoutCase[] }[] = [
  { about: "each fault is found", cases: FAULTS },
  { about: "each text without words is found", cases: EMPTY },
  { about: "words that do not stand out from a shape are found", cases: ON_SHAPES },
  { about: "nothing is found that is meant to be so", cases: MEANT },
];

export const deckOf = (cases: readonly { html: string }[]): string => cases.map(({ html }) => `<section>${html}</section>`).join("");

/** What a finding of each kind says, of things whose place and size every browser agrees on. */
export const saidOf: { html: string; finding: LayoutFinding }[] = [
  {
    html: fill({ at: [-300, 1080, 250, 50] }),
    finding: { kind: "off_canvas", elements: [{ id: "n1", box: { x: -300, y: 1080, width: 250, height: 50 } }], past: { left: 300, bottom: 50 } },
  },
  {
    html: group({ at: [100, 200, 300, 100], look: "background-color:#eeeeee" }, `<div style="width:500px;height:150px;background-color:#cccccc"></div>`),
    finding: { kind: "overflow", elements: [{ id: "n1", box: { x: 100, y: 200, width: 300, height: 100 } }], content: { width: 500, height: 150 } },
  },
  {
    html: words("Title", { at: [15, 100, 400, 60] }),
    finding: { kind: "near_edge", elements: [{ id: "n1", box: { x: 15, y: 100, width: 400, height: 60 } }], gap: { left: 15 } },
  },
  {
    html: `<chart ${styled({ at: [1700, 100, 600, 400], look: "font-size:24px" })}>${CSV}</chart>`,
    finding: { kind: "off_canvas", elements: [{ id: "n1", box: { x: 1700, y: 100, width: 600, height: 400 } }], past: { right: 380 } },
  },
  {
    html: words("Words", { at: [100, 100, 400, 60], look: "color:#808080" }),
    finding: { kind: "contrast", elements: [{ id: "n1", box: { x: 100, y: 100, width: 400, height: 60 } }], ratio: 3.9, least: 4.5, color: "#808080", behind: "#ffffff" },
  },
  {
    html: words(`Words <span style="color:#888888">pale</span> <span style="color:#bbbbbb">paler</span> <span style="color:#777777">not as pale</span>`, { at: [100, 100, 400, 60] }),
    finding: { kind: "contrast", elements: [{ id: "n1", box: { x: 100, y: 100, width: 400, height: 60 } }], ratio: 1.9, least: 4.5, color: "#bbbbbb", behind: "#ffffff" },
  },
  {
    html: wordsOn("background-color:#000000;opacity:0.5", "#555555"),
    finding: { kind: "contrast", elements: [{ id: "n2", box: { x: 100, y: 100, width: 400, height: 60 } }], ratio: 1.8, least: 4.5, color: "#555555", behind: "#808080" },
  },
  {
    html: group({ at: [0, 0, 600, 200], look: "opacity:0.5" }, words("Words", { at: [100, 100, 400, 60], look: "opacity:0.5;color:#000000" })),
    finding: { kind: "contrast", elements: [{ id: "n2", box: { x: 100, y: 100, width: 400, height: 60 } }], ratio: 1.8, least: 4.5, color: "#bfbfbf", behind: "#ffffff" },
  },
  {
    html: wordsOn("background:linear-gradient(#888888,#888888) 0 0/50% auto no-repeat", "#999999"),
    finding: { kind: "contrast", elements: [{ id: "n2", box: { x: 100, y: 100, width: 400, height: 60 } }], ratio: 2.8, least: 4.5, color: "#999999", behind: "#ffffff" },
  },
  {
    html: words("Words", { at: [100, 100, 400, 60], look: "font-size:14.5px" }),
    finding: { kind: "small_text", elements: [{ id: "n1", box: { x: 100, y: 100, width: 400, height: 60 } }], size: 14, least: 24 },
  },
  {
    html: words("&nbsp;", { at: [100, 100, 400, 60] }),
    finding: { kind: "empty", elements: [{ id: "n1", box: { x: 100, y: 100, width: 400, height: 60 } }] },
  },
];

/** Findings whose numbers go by the letters, so they hold only where each letter is as wide as the next. */
export const measuredOf: typeof saidOf = [
  {
    html: words(LONG, { at: [100, 100, 400, 60], look: "padding-left:40px" }),
    finding: { kind: "overflow", elements: [{ id: "n1", box: { x: 100, y: 100, width: 400, height: 60 } }], content: { width: 440, height: 299 } },
  },
  {
    html: words("Some words", { at: [100, 100, 400, 60] }) + fill({ at: [90, 90, 500, 80] }),
    finding: { kind: "overlap", elements: [{ id: "n1", box: { x: 100, y: 100, width: 400, height: 60 } }, { id: "n2", box: { x: 90, y: 90, width: 500, height: 80 } }], area: 3584 },
  },
];
