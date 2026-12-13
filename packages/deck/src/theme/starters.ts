import type { Style } from "../properties/styles.js";
import type { Layouts } from "./layouts.js";
import type { Theme } from "./theme.js";

const ROOM = "padding:104px 120px";

const DOWN = `display:flex; flex-direction:column; row-gap:56px; ${ROOM}`;

/** A neutral ground that is seen on a light slide and on a dark one. */
const TINT = "#80808024";

const THIN = "2px solid #80808066";

const REST = "flex-grow:1; flex-shrink:1; flex-basis:0px; min-height:0px";

const HEADING = '<h2 id="title" class="heading">What this slide says</h2>';

const section = (style: string, ...held: string[]): string => `<section style="${style}">\n  ${held.join("\n  ")}\n</section>`;

const CELL = `display:flex; flex-direction:column; justify-content:center; border-top:${THIN}`;

const figure = (name: string): string =>
  `  <div style="grid-column:1; padding-right:72px; ${CELL}"><p id="${name}" class="figure">42%</p></div><div style="grid-column:2; ${CELL}"><p id="${name}-is" class="label">What the number says</p></div>`;

const column = (name: string, accent: string): string => `<div id="${name}" class="body" style="width:100%; height:100%; display:flex; flex-direction:column; row-gap:28px; padding-top:36px; border-top:8px solid ${accent}">${name}</div>`;

/** What a deck that has no layouts of its own offers. An element with an `id` is one to fill. */
export const STARTERS: Layouts = {
  title: section(
    `display:flex; flex-direction:column; justify-content:space-between; ${ROOM}; background:var(--ink)`,
    '<div style="width:160px; height:16px; background:var(--accent)"></div>',
    '<div style="display:flex; flex-direction:column; row-gap:40px"><h1 id="title" class="title" style="color:var(--paper)">Title</h1><p id="subtitle" class="subtitle" style="color:var(--paper)">Subtitle</p></div>',
  ),
  section: section(`display:flex; flex-direction:column; justify-content:center; row-gap:40px; ${ROOM}; background:var(--accent)`, '<h2 id="title" class="title" style="color:var(--paper)">Section</h2>', '<p id="subtitle" class="subtitle" style="color:var(--paper)">What it is about</p>'),
  "title-body": section(
    "display:grid; grid-template-columns:minmax(0px, 5fr) minmax(0px, 8fr); align-items:stretch",
    `<div style="display:flex; flex-direction:column; justify-content:center; padding:104px 64px 104px 120px; background:${TINT}; border-left:24px solid var(--accent)">${HEADING}</div>`,
    '<div id="body" class="body" style="display:flex; flex-direction:column; justify-content:center; width:100%; height:100%; padding:80px 120px 80px 96px">A list, some words or a picture</div>',
  ),
  "two-columns": section(DOWN, HEADING, `<div style="${REST}; width:100%; display:grid; grid-template-columns:minmax(0px, 1fr) minmax(0px, 1fr); column-gap:80px">`, `  ${column("left", "var(--muted)")}`, `  ${column("right", "var(--accent)")}`, "</div>"),
  wide: section(DOWN, HEADING, `<div id="main" style="${REST}; width:100%">A chart or a table</div>`),
  numbers: section(`display:flex; flex-direction:column; ${ROOM}`, `<div style="padding-bottom:40px">${HEADING}</div>`, `<div style="${REST}; width:100%; display:grid; grid-template-columns:auto minmax(640px, 1fr)">`, ...["first", "second", "third", "fourth"].map(figure), "</div>"),
  "big-number": section(`display:flex; flex-direction:column; justify-content:center; row-gap:52px; ${ROOM}`, '<p id="number" class="number">42%</p>', '<p id="label" class="subtitle">What the number says</p>'),
  "picture-caption": section("display:flex; flex-direction:column", `<div id="picture" style="${REST}; width:100%">Picture</div>`, '<p id="caption" class="caption" style="padding:32px 120px">What it shows</p>'),
  quote: section(`display:flex; flex-direction:column; justify-content:center; ${ROOM}`, '<div style="display:flex; flex-direction:column; row-gap:48px; padding-left:64px; border-left:16px solid var(--accent)"><p id="quote" class="quote">What somebody said</p><p id="by" class="label">Who said it</p></div>'),
  closing: section(`display:flex; flex-direction:column; justify-content:space-between; row-gap:40px; ${ROOM}; background:var(--accent)`, '<h2 id="title" class="title" style="color:var(--paper)">What to do now</h2>', '<p id="subtitle" class="subtitle" style="color:var(--paper)">What follows from it</p>'),
};

const HEAD: Style = { "font-family": "var(--head)", "font-weight": "700" };

const TITLE: Style = { ...HEAD, "text-wrap": "balance" };

const HEADING_LOOK: Style = { ...TITLE, "font-size": "72px", "line-height": "1.12" };

/** The styles that the starters name. A deck that has one of the name keeps its own. */
export const STARTER_STYLES: ReadonlyMap<string, Style> = new Map<string, Style>([
  ["title", { ...TITLE, "font-size": "128px", "line-height": "1.06" }],
  ["heading", HEADING_LOOK],
  ["subtitle", { "font-size": "48px", "line-height": "1.35" }],
  ["body", { "font-size": "52px", "line-height": "1.35" }],
  ["caption", { "font-size": "32px", "line-height": "1.4" }],
  ["quote", { ...TITLE, "font-size": "72px", "line-height": "1.25" }],
  ["number", { ...HEAD, color: "var(--accent)", "font-size": "320px", "line-height": "1" }],
  ["figure", { ...HEAD, color: "var(--accent)", "font-size": "128px", "line-height": "1" }],
  ["label", { color: "var(--muted)", "font-size": "44px", "line-height": "1.2" }],
]);

const SANS = "Avenir Next, Segoe UI, Roboto, Helvetica Neue, sans-serif";

/** The theme that the starters are made for. A deck keeps what it has of it, and gets the rest. */
export const STARTER_THEME: Pick<Theme, "colors" | "fonts" | "kinds"> = {
  colors: { paper: "#f7f3ea", ink: "#16262c", accent: "#c4482c", muted: "#586569" },
  fonts: { head: SANS, body: SANS },
  kinds: {
    slide: { background: "var(--paper)", color: "var(--ink)", "font-family": "var(--body)", "font-size": "44px", "line-height": "1.35" },
    h1: HEADING_LOOK,
    h2: HEADING_LOOK,
    h3: { "font-family": "var(--head)", "font-size": "48px", "line-height": "1.2" },
    ul: { "padding-left": "48px", "row-gap": "36px" },
    ol: { "padding-left": "56px", "row-gap": "36px" },
    table: { width: "100%" },
    th: { "padding-top": "16px", "padding-bottom": "16px", "padding-right": "24px", color: "var(--muted)", "font-size": "32px", "text-align": "left" },
    td: { "padding-top": "18px", "padding-bottom": "18px", "padding-right": "24px", "border-top": THIN, "font-size": "40px" },
  },
};
