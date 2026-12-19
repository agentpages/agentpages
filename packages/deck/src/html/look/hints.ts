import { faultMessage } from "@agentpages/things";
import { isStyleName, styleFault } from "../../properties/style-fault.js";
import { cut } from "../faults/faults.js";

const DRAW = "Draw it in an <svg>";
const GROUP = "Use a flex or grid group with a gap";
const COLUMNS = "Give grid-template-columns, and put each row's extra parts in a group of their own";
const STILL = "A slide does not move by CSS. For a reveal, put step=\"1\" and enter=\"fade\", \"rise\" or \"pop\" on the element";

/** What to write in place of a property of CSS that no slide has. */
const INSTEAD: Readonly<Record<string, string>> = {
  "clip-path": DRAW,
  mask: DRAW,
  "mask-image": DRAW,
  "-webkit-mask-image": DRAW,
  "background-clip": DRAW,
  "-webkit-background-clip": DRAW,
  "-webkit-text-fill-color": "Use color, or draw the words in an <svg> with a gradient",
  "-webkit-text-stroke": DRAW,
  "backdrop-filter": "Use a background that is half clear, such as #ffffff80",
  float: GROUP,
  clear: GROUP,
  "column-count": GROUP,
  columns: GROUP,
  "flex-wrap": "Use display: grid with grid-template-columns, such as repeat(3, 1fr)",
  "grid-template-rows": COLUMNS,
  "grid-template-areas": COLUMNS,
  "grid-template": COLUMNS,
  "grid-row": COLUMNS,
  "grid-auto-flow": COLUMNS,
  "grid-auto-rows": COLUMNS,
  "grid-area": COLUMNS,
  "justify-items": "Use a flex group with align-items, or align-self on each",
  "justify-self": "Use a flex group with align-items, or align-self on each",
  "align-content": "Use a flex group with justify-content",
  overflow: "Leave it out: a slide is cut at its edge, and a picture at its own box, with object-fit and border-radius",
  "box-sizing": "Leave it out: every width has the padding and the border in it",
  animation: STILL,
  "animation-name": STILL,
  "min-width": "Give a width, or flex",
  "max-height": "Give a height",
  "aspect-ratio": "Give a width and a height",
  "transform-origin": "Leave it out: an element turns about its middle. Use left and top to place it",
  scale: "Give the width, the height and the font-size you want",
  translate: "Use left and top, a margin, or a flex group that centres",
  "border-image": "Use a border of one colour, or draw it in an <svg>",
  "border-spacing": "Leave it out: cells touch. Give them padding, or use a grid group of boxes",
  "border-collapse": "Leave it out, or write collapse: the borders of cells are one",
  "list-style-type": "Use <ul> for dots and <ol> for numbers, or list-style: none and an element for each mark",
  "text-decoration-style": "The line under words is solid: leave the style out, or draw another line in an <svg>",
  "text-indent": "Use padding-left",
  "text-overflow": "Make the box wide enough for its words",
  outline: "Use a border",
  "outline-offset": "Use a border",
  content: "Put the words in an element",
  direction: 'Put dir="rtl" on the element',
};

/** What to write in place of some value of a property that a slide has. */
const INSTEAD_OF_VALUE: Readonly<Record<string, string>> = {
  position: "Use absolute, and left and top in px of the slide",
  transform: "To centre or shift, use left and top, a margin, or a flex group; for a size, give the one you want",
  background: "A picture is url(file:<id>) with cover, contain or 100%, and what else there is can be drawn in an <svg>",
  "box-shadow": "For more than one, put a second element behind",
  "vertical-align": "It is for the cells of a table. To line up a box and words, put them in a group with display: flex and align-items: center",
  "text-shadow": "For more than one, keep the strongest",
  "font-size": "For clamp() and the like give one size: a slide has one",
};

/** Why a property of CSS cannot be kept, and what to write. */
export const unknownReason = (name: string): string => {
  const instead = Object.hasOwn(INSTEAD, name) ? INSTEAD[name] : undefined;
  if (instead !== undefined) return `${name} is not kept. ${instead}`;
  const fault = styleFault(name, "");
  return fault === undefined ? `${name} is not kept here` : faultMessage(fault).replace(/\.$/u, "");
};

/** Why a value cannot be kept, as it was written, and what may be. */
export const valueReason = (name: string, text: string): string => {
  const allowed = isStyleName(name) ? styleFault(name, null)?.allowed : undefined;
  const instead = Object.hasOwn(INSTEAD_OF_VALUE, name) ? `. ${String(INSTEAD_OF_VALUE[name])}` : "";
  return `${name} is "${cut(text)}", and takes ${allowed ?? "another value"}${instead}`;
};
