import type { Style } from "../properties/styles.js";
import type { Layouts } from "./layouts.js";

const MIDDLE = "display:flex; flex-direction:column; justify-content:center; row-gap:32px; padding:96px 128px";

const DOWN = "display:flex; flex-direction:column; row-gap:48px; padding:96px 128px";

const REST = "width:100%; flex-grow:1; flex-shrink:1; flex-basis:0px; min-height:0px";

const COLUMNS = "display:grid; grid-template-columns:minmax(0px, 1fr) minmax(0px, 1fr); column-gap:64px";

const HEADING = '<h2 id="title" class="heading">What this slide says</h2>';

const section = (style: string, ...held: string[]): string => `<section style="${style}">\n  ${held.join("\n  ")}\n</section>`;

/** What a deck that has no layouts of its own offers. An element with an `id` is one to fill. */
export const STARTERS: Layouts = {
  title: section(MIDDLE, '<h1 id="title" class="title">Title</h1>', '<p id="subtitle" class="subtitle">Subtitle</p>'),
  section: section(MIDDLE, '<h2 id="title" class="title">Section</h2>', '<p id="subtitle" class="subtitle">What it is about</p>'),
  "title-body": section(DOWN, HEADING, `<div id="body" class="body" style="${REST}">Text, a list, a picture or a chart</div>`),
  "two-columns": section(DOWN, HEADING, `<div style="${REST}; ${COLUMNS}">`, '  <div id="left" class="body" style="width:100%; height:100%">Left</div>', '  <div id="right" class="body" style="width:100%; height:100%">Right</div>', "</div>"),
  "picture-caption": section(DOWN, `<div id="picture" class="body" style="${REST}">Picture</div>`, '<p id="caption" class="caption">What it shows</p>'),
  quote: section(MIDDLE, '<p id="quote" class="quote">What somebody said</p>', '<p id="by" class="subtitle">Who said it</p>'),
  "big-number": section(MIDDLE, '<p id="number" class="number">42%</p>', '<p id="label" class="subtitle">What the number says</p>'),
  closing: section(MIDDLE, '<h2 id="title" class="title">Thank you</h2>', '<p id="subtitle" class="subtitle">What comes next</p>'),
};

/** The styles that the starters name. A deck that has one of the name keeps its own. */
export const STARTER_STYLES: ReadonlyMap<string, Style> = new Map<string, Style>([
  ["title", { "font-size": "112px", "font-weight": "700", "line-height": "1.1" }],
  ["heading", { "font-size": "64px", "font-weight": "700", "line-height": "1.15" }],
  ["subtitle", { "font-size": "40px", "line-height": "1.4" }],
  ["body", { "font-size": "36px", "line-height": "1.45" }],
  ["caption", { "font-size": "28px", "line-height": "1.4" }],
  ["quote", { "font-size": "72px", "line-height": "1.3" }],
  ["number", { "font-size": "320px", "font-weight": "700", "line-height": "1" }],
]);
