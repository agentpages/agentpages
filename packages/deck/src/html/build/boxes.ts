import { textOfAll } from "../css/nodes.js";
import { cut } from "../faults/faults.js";
import type { Environment, Look, Stray } from "../look/look.js";
import { classesIn, isTag, type SourceNode, type TagNode, type TextNode } from "../source/nodes.js";
import { valueOf } from "./draft.js";
import { centred } from "./grid.js";
import { type Making, refuse, shownLook } from "./making.js";

/** An element with its look, and what is in it. */
export interface Box {
  node: TagNode;
  look: Look;
  /** How it is laid out where it stands: CSS makes a block of what is in a flex group. */
  display: string;
  children: Inside[];
}

/** What an element holds. */
export type Inside = Box | TextNode;

export const isBox = (inside: Inside): inside is Box => "look" in inside;

/** Tags that stand in a line of words. */
const WORD_TAGS = new Set(["span", "b", "strong", "i", "em", "cite", "dfn", "small", "u", "ins", "s", "del", "a", "code", "kbd", "samp", "var", "br", "mark", "sup", "sub", "label", "time", "abbr"]);

const BLOCK_TAGS = new Set([
  "section", "div", "article", "header", "footer", "main", "nav", "figure", "figcaption", "aside", "blockquote", "address", "hr",
  "h1", "h2", "h3", "h4", "h5", "h6", "p", "pre", "ul", "ol", "li", "dl", "dt", "dd", "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption",
]);

/** Tags that draw something of their own. */
const DRAWN_TAGS = new Set(["svg", "img", "video", "shape", "line", "chart", "frame"]);

const INSTEAD: Readonly<Record<string, string>> = {
  canvas: "Draw it in an <svg>",
  iframe: 'Show another page with <frame page="its pageId">',
  script: "A slide runs no script",
  button: "Use a <div>, or an <a> around the words",
  input: "Use a <div>",
  picture: "Use one <img>",
  link: "Fonts and stylesheets are not loaded. Name the fonts of a computer, with a family such as sans-serif after them",
};

const unknownTag = (tag: string): string =>
  `A slide has no <${tag}>. ${INSTEAD[tag] ?? "There are headings, <p>, lists, tables, <div> and its kin, <span> and its kin, <a>, <img>, <video>, <svg>, <shape>, <line>, <chart> and <frame>"}`;

const isKnown = (tag: string): boolean => WORD_TAGS.has(tag) || BLOCK_TAGS.has(tag) || DRAWN_TAGS.has(tag);

export const isDrawn = ({ node }: Box): boolean => DRAWN_TAGS.has(node.tag);

/** Whether something is words in a line, with nothing in them that is a box. */
export const isWords = (inside: Inside): inside is TextNode | (Box & { display: "inline" }) => {
  if (!isBox(inside)) return true;
  return inside.display === "inline" && !isDrawn(inside) && inside.children.every(isWords);
};

export const isPre = ({ inherited }: Environment): boolean => inherited["white-space"].startsWith("pre");

const SPACE_ONLY = /^[ \t\n\r\f]*$/u;

/** Whether something is only the space between tags. */
export const isBlank = (inside: Inside): boolean => !isBox(inside) && SPACE_ONLY.test(inside.text);

/** Whether words in a line show anything: a letter, or a break. */
export const isShown = (inside: Inside, around: Environment): boolean => {
  if (!isBox(inside)) return isPre(around) ? inside.text !== "" : !isBlank(inside);
  return inside.node.tag === "br" || inside.children.some((child) => isShown(child, inside.look.environment));
};

const isLaidOut = (display: string): boolean => /(?:flex|grid)$/u.test(display);

/** Whether what is in an element is laid out as flex or grid has it. */
export const isFlex = (box: Box): boolean => isLaidOut(box.display) || box.node.tag === "shape";

/** A tag that only holds words makes a block of itself when it holds one. */
const displayWith = (children: readonly Inside[], { look: { display }, node }: Pick<Box, "look" | "node">): string =>
  display === "inline" && !DRAWN_TAGS.has(node.tag) && children.some((child) => isBox(child) && !isWords(child) && !isDrawn(child)) ? "block" : display;

/** Gives every element of a slide its look. */
export class Boxes {
  readonly #making: Making;

  constructor(making: Making) {
    this.#making = making;
  }

  /** An element and all that is in it, or nothing when it is not shown. */
  of(node: TagNode, around: Environment): Box | undefined {
    if (!isKnown(node.tag)) {
      refuse(this.#making, { node, code: "tag_unknown", reason: unknownTag(node.tag) });
      return undefined;
    }
    const look = shownLook(this.#making, { node, around });
    if (look === undefined) return undefined;
    const inner = this.#inside(node, look);
    const display = displayWith(inner, { look, node });
    const isInFlex = isLaidOut(display) || node.tag === "shape";
    const shown = inner.filter((child) => isInFlex || !isBox(child) || child.node.isImplied !== true);
    const isOne = shown.filter((child) => !isBlank(child)).length <= 1;
    return centred({ node, look, display, children: shown.map((child) => blockified(child, isInFlex)) }, isOne);
  }

  #inside(node: TagNode, look: Look): Inside[] {
    if (node.tag === "svg" || node.tag === "chart") return [];
    const children = node.children.flatMap((child) => this.#one(child, look.environment));
    return [...this.#made(node, { look, pseudo: "before" }), ...children, ...this.#made(node, { look, pseudo: "after" })];
  }

  #one(child: SourceNode, around: Environment): Inside[] {
    if (isTag(child) && child.tag === "style") return [];
    const inside = isTag(child) ? this.of(child, around) : child;
    return inside === undefined ? [] : [inside];
  }

  /** What `::before` or `::after` puts in an element. */
  #made(node: TagNode, { look: { environment }, pseudo }: { look: Look; pseudo: "before" | "after" }): Box[] {
    const look = this.#making.styler.lookOf(node, { around: environment, pseudo });
    const content = look.strays.get("content");
    if (content === undefined || look.display === "none" || /^(?:none|normal)$/iu.test(textOfAll(content.parts))) return [];
    const text = this.#contentText(content);
    const made: TagNode = { tag: "span", attributes: new Map(), classes: classesIn(), children: [], parent: node, position: 0, place: content.declaration.place };
    return [{ node: made, look, display: look.display, children: text === "" ? [] : [{ text, place: made.place }] }];
  }

  #contentText({ parts, declaration: { place, element, text } }: Stray): string {
    const texts = parts.flatMap((part) => (part.type === "String" ? [part.value] : []));
    if (texts.length < parts.length) this.#making.faults.add({ code: "style_value", place, element, property: "content", reason: `content is ${cut(text)}, and takes words in quotes, such as "→"` });
    return texts.join("");
  }
}

const blockified = (child: Inside, isInFlex: boolean): Inside =>
  isBox(child) && child.display === "inline" && child.node.tag !== "br" && (isInFlex || valueOf(child.look, "position") === "absolute") ? { ...child, display: "block" } : child;
