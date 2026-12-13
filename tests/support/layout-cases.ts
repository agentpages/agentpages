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

const words = (text: string, spot: Spot): string => `<p ${styled({ ...spot, look: `font-size:32px;color:#111111;${spot.look ?? ""}` })}>${text}</p>`;

const fill = (spot: Spot): string => `<div ${styled({ ...spot, look: `background-color:#dddddd;${spot.look ?? ""}` })}></div>`;

const group = (spot: Spot, html: string): string => `<div ${styled(spot)}>${html}</div>`;

const photo = (spot: Spot): string => `<img src="file:dusk" alt="Dusk" ${styled(spot)}>`;

/** Two figures of one digit each, the second of which begins this far right of the first. */
const digits = (offset: number, look = ""): string => [100, 100 + offset].map((left, at) => words(String(at + 1), { at: [left, 100, 90, 200], look: `font-size:160px;font-family:'Courier New',monospace;${look}` })).join("");

const LONG = "Far too many words for a box that is this low and this narrow. ".repeat(3);

const CSV = `\n{"mark":"bar","x":"name","y":["a"]}\n\nname,a\nx,1\ny,2\n`;

const FAULTS: LayoutCase[] = [
  { name: "words past the right edge", html: words("Badge off the right edge", { at: [1700, 900, 400, 60] }), finds: ["off_canvas"] },
  { name: "words over the top edge", html: words("Badge", { at: [100, -30, 400, 60] }), finds: ["off_canvas"] },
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
  { name: "words under a picture", html: words("Some words", { at: [100, 100, 400, 60] }) + photo({ at: [90, 90, 500, 80] }), finds: ["overlap"] },
  { name: "figures that read as one", html: digits(100), finds: ["touching"] },
  { name: "pale words on white", html: words("Pale", { at: [100, 100, 400, 60], look: "color:#808080" }), finds: ["contrast"] },
  { name: "pale words on a fill", html: fill({ at: [90, 90, 500, 80], look: "background-color:#336699" }) + words("Pale", { at: [100, 100, 400, 60] }), finds: ["contrast"] },
  { name: "large words that are paler than large words may be", html: words("Pale", { at: [100, 100, 400, 80], look: "font-size:44px;color:#999999" }), finds: ["contrast"] },
  { name: "words that are half clear", html: words("Pale", { at: [100, 100, 400, 60], look: "opacity:0.4" }), finds: ["contrast"] },
  { name: "words that stand out from no colour of a gradient", html: fill({ at: [90, 90, 500, 80], look: "background-image:linear-gradient(90deg,#222222,#333333)" }) + words("Dark", { at: [100, 100, 400, 60] }), finds: ["contrast"] },
  { name: "words that are too small", html: words("Tiny", { at: [100, 100, 400, 60], look: "font-size:23px" }), finds: ["small_text"] },
  { name: "a text with no words", html: words("&nbsp;", { at: [100, 100, 400, 60] }), finds: ["empty"] },
];

const EMPTY: LayoutCase[] = [["h1", ""], ["h2", ""], ["h3", ""], ["pre", ""], ["ul", "li"], ["ol", "li"]].map(([tag = "", item = ""]) => ({
  name: `an empty ${tag}`,
  html: `<${tag} ${styled({ at: [100, 100, 400, 60] })}>${item === "" ? "&nbsp;" : `<${item}>&nbsp;</${item}>`}</${tag}>`,
  finds: ["empty"],
}));

const MEANT: LayoutCase[] = [
  { name: "words on a picture", html: photo({ at: [0, 0, 1920, 1080] }) + words("Over the photo", { at: [100, 100, 400, 60], look: "color:#eeeeee" }), finds: [] },
  { name: "a label on a shape", html: `<shape kind="ellipse" ${styled({ at: [90, 90, 500, 200], look: "background-color:#dddddd" })}></shape>${words("Label", { at: [200, 150, 200, 60] })}`, finds: [] },
  { name: "words in a card", html: group({ at: [90, 90, 500, 200], look: "background-color:#dddddd" }, `<p style="width:400px;height:50px;font-size:32px;color:#111111">In the card</p>`), finds: [] },
  { name: "a background past every edge", html: fill({ at: [-20, -20, 1960, 1120] }), finds: [] },
  { name: "a picture that bleeds off the slide", html: photo({ at: [1700, 900, 400, 300] }), finds: [] },
  { name: "a label whose fill goes past the edge and whose words do not", html: words("Tab", { at: [-20, 100, 200, 60], look: "padding-left:40px;background-color:#eeeeee" }), finds: [] },
  { name: "a picture pinned half out of its card", html: group({ at: [100, 100, 300, 200], look: "background-color:#eeeeee" }, photo({ at: [200, -50, 200, 100] })), finds: [] },
  { name: "a box that a margin pulls out of its card", html: group({ at: [100, 100, 300, 200], look: "background-color:#eeeeee" }, `<div style="margin-left:-20px;width:100px;height:50px;background-color:#cccccc"></div>`), finds: [] },
  { name: "large words that are as pale as large words may be", html: words("Pale", { at: [100, 100, 400, 80], look: "font-size:44px;color:#808080" }), finds: [] },
  { name: "words that stand out from a colour of a gradient", html: fill({ at: [90, 90, 500, 80], look: "background-image:linear-gradient(90deg,#222222,#eeeeee)" }) + words("Dark", { at: [100, 100, 400, 60] }), finds: [] },
  { name: "a huge faint word behind the others", html: words("NO", { at: [-100, -100, 1200, 700], look: "font-size:600px;color:#dddddd;opacity:0.5" }) + words("Over it", { at: [300, 300, 400, 60] }), finds: [] },
  { name: "words that blend with what is behind them", html: words("NO", { at: [100, 100, 400, 60], look: "color:#dddddd;mix-blend-mode:multiply" }), finds: [] },
  { name: "words of the least size", html: words("Small", { at: [100, 100, 400, 60], look: "font-size:24px" }), finds: [] },
  { name: "words in a group that blends", html: group({ at: [0, 0, 600, 200], look: "mix-blend-mode:multiply" }, words("NO", { at: [100, 100, 400, 60], look: "color:#dddddd" })), finds: [] },
  { name: "small words in a group that blends", html: group({ at: [0, 0, 600, 200], look: "mix-blend-mode:multiply" }, words("NO", { at: [100, 100, 400, 60], look: "font-size:20px" })), finds: [] },
  { name: "a box that an offset moves out of its card", html: group({ at: [100, 100, 300, 200], look: "background-color:#eeeeee" }, `<div style="position:relative;left:250px;width:100px;height:50px;background-color:#cccccc"></div>`), finds: [] },
  { name: "a box that is moved out of its card", html: group({ at: [100, 100, 300, 200], look: "background-color:#eeeeee" }, `<div style="transform:rotate(90deg);width:280px;height:20px;background-color:#cccccc"></div>`), finds: [] },
  { name: "words that touch those under them by a hair", html: words("One", { at: [100, 100, 400, 40], look: "line-height:1.2" }) + words("Two", { at: [100, 120, 400, 40], look: "line-height:1.2" }), finds: [] },
  { name: "figures with a space between them", html: digits(140), finds: [] },
  { name: "figures close to each other that are turned", html: digits(104, "transform:rotate(3deg);"), finds: [] },
  { name: "a unit close to a large figure", html: words("4", { at: [100, 100, 100, 200], look: "font-size:160px;font-family:'Courier New',monospace" }) + words("k", { at: [215, 180, 60, 60], look: "font-size:44px" }), finds: [] },
  { name: "a small picture whose file is not there", html: photo({ at: [100, 100, 60, 30] }), finds: [] },
  { name: "a text that is only a border", html: words("&nbsp;", { at: [100, 100, 400, 60], look: "border-left:4px solid #111111" }), finds: [] },
  { name: "a box pinned to the corner of a smaller one", html: group({ at: [100, 100, 300, 200], look: "background-color:#eeeeee" }, fill({ at: [0, 0, 400, 100] })), finds: [] },
  { name: "a box that is turned", html: group({ at: [100, 100, 300, 100], look: "background-color:#eeeeee;transform:rotate(5deg)" }, `<div style="width:320px;height:50px;background-color:#cccccc"></div>`), finds: [] },
  { name: "words a little higher than a box that nobody sees", html: words("Word", { at: [100, 100, 200, 24], look: "line-height:1.2" }), finds: [] },
  { name: "a footnote", html: words(`Words<sup style="font-size:14px">1</sup>`, { at: [100, 100, 400, 60] }), finds: [] },
  { name: "a fill written as a text", html: words("&nbsp;", { at: [100, 100, 400, 60], look: "background-color:#eeeeee" }), finds: [] },
  { name: "words on two lines that are close to each other", html: words("One", { at: [100, 100, 400, 120], look: "font-size:100px" }) + words("Two", { at: [100, 185, 400, 120], look: "font-size:100px" }), finds: [] },
];

/** Every fault, and everything that looks like one and is meant to be so. Each list is a deck, with a slide for each case. */
export const caseDecks: { about: string; cases: LayoutCase[] }[] = [
  { about: "each fault is found", cases: FAULTS },
  { about: "each text without words is found", cases: EMPTY },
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
    html: words("Words", { at: [100, 100, 400, 60], look: "color:#808080" }),
    finding: { kind: "contrast", elements: [{ id: "n1", box: { x: 100, y: 100, width: 400, height: 60 } }], ratio: 3.9, least: 4.5, color: "#808080", behind: "#ffffff" },
  },
  {
    html: words(`Words <span style="color:#888888">pale</span> <span style="color:#bbbbbb">paler</span> <span style="color:#777777">not as pale</span>`, { at: [100, 100, 400, 60] }),
    finding: { kind: "contrast", elements: [{ id: "n1", box: { x: 100, y: 100, width: 400, height: 60 } }], ratio: 1.9, least: 4.5, color: "#bbbbbb", behind: "#ffffff" },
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
