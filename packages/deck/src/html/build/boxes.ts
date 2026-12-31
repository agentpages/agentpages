import type { StyleName } from "../../properties/styles.js";
import { textOfAll } from "../css/nodes.js";
import { DECORATION } from "../decoration.js";
import { cut } from "../faults/faults.js";
import { isInherited } from "../look/base.js";
import type { Environment, HtmlLook, Stray } from "../look/look.js";
import { classesIn, isTag, type SourceNode, type TagNode, type TextNode } from "../source/nodes.js";
import { isPinned, valueOf } from "./draft.js";
import { centred } from "./grid.js";
import { type HtmlMaking, refuse, refuseLook, shownLook } from "./making.js";

/** An element with its look, and what is in it. */
export interface HtmlBox {
  node: TagNode;
  look: HtmlLook;
  /** How it is laid out where it stands: CSS makes a block of what is in a flex group. */
  display: string;
  children: HtmlInside[];
}

/** What an element holds. */
export type HtmlInside = HtmlBox | TextNode;

export const isBox = (inside: HtmlInside): inside is HtmlBox => "look" in inside;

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

export const isDrawn = ({ node }: HtmlBox): boolean => DRAWN_TAGS.has(node.tag);

/** Whether something is words in a line, with nothing in them that is a box. */
export const isWords = (inside: HtmlInside): inside is TextNode | (HtmlBox & { display: "inline" }) => {
  if (!isBox(inside)) return true;
  return inside.display === "inline" && !isDrawn(inside) && inside.children.every(isWords);
};

export const isPre = ({ inherited }: Environment): boolean => inherited["white-space"].startsWith("pre");

const SPACE_ONLY = /^[ \t\n\r\f]*$/u;

/** Whether something is only the space between tags. */
export const isBlank = (inside: HtmlInside): boolean => !isBox(inside) && SPACE_ONLY.test(inside.text);

/** Whether words in a line show anything: a letter, or a break. */
export const isShown = (inside: HtmlInside, around: Environment): boolean => {
  if (!isBox(inside)) return isPre(around) ? inside.text !== "" : !isBlank(inside);
  return inside.node.tag === "br" || inside.children.some((child) => isShown(child, inside.look.environment));
};

/** Whether what is in an element is laid out as flex or grid has it. */
export const isFlex = ({ display }: Pick<HtmlBox, "display">): boolean => /flex|grid/u.test(display);

/** A shape lays out what it holds, unless its CSS says more. A tag that only holds words makes a block of itself when it holds one. */
const displayWith = (children: readonly HtmlInside[], { look, node }: Pick<HtmlBox, "look" | "node">): string => {
  if (node.tag === "shape") return valueOf(look, "display") ?? look.display;
  return look.display === "inline" && children.some((child) => !isWords(child) && !isDrawn(child)) ? "block" : look.display;
};

/** What an element that stands in a line does to a box in it as a block would. */
const REACHING: ReadonlySet<StyleName> = new Set([...DECORATION, "opacity", "filter", "mix-blend-mode", "position", "left", "top", "right", "bottom", "z-index"] as const);

/** Refuses the look of an element that stands in a line and holds a box: a browser gives it to no box. */
const reportSplit = (making: HtmlMaking, box: HtmlBox): void => {
  if (box.look.display !== "inline" || box.display !== "block" || isPinned(box.look)) return;
  refuseLook(making, {
    box,
    code: "words_box",
    isKept: (name) => isInherited(name) || REACHING.has(name),
    reasonOf: ({ name, text }) => `${name}: ${cut(text)} does nothing for the box in this <${box.node.tag}>, which stands in a line. Write display: block on it`,
  });
};

/** Gives every element of a slide its look. */
export class Boxes {
  readonly #making: HtmlMaking;

  constructor(making: HtmlMaking) {
    this.#making = making;
  }

  /** An element and all that is in it, or nothing when it is not shown. */
  of(node: TagNode, around: Environment): HtmlBox | undefined {
    if (!isKnown(node.tag)) {
      refuse(this.#making, { node, code: "tag_unknown", reason: unknownTag(node.tag) });
      return undefined;
    }
    const look = shownLook(this.#making, { node, around });
    if (look === undefined) return undefined;
    const inner = this.#inside(node, look);
    const display = displayWith(inner, { look, node });
    const isInFlex = isFlex({ display });
    if (!isInFlex) for (const child of inner.filter(isBox)) reportSplit(this.#making, child);
    const isOne = inner.filter((child) => !isBlank(child)).length <= 1;
    return centred({ node, look, display, children: inner.map((child) => blockified(child, isInFlex)) }, isOne);
  }

  #inside(node: TagNode, look: HtmlLook): HtmlInside[] {
    if (node.tag === "svg" || node.tag === "chart") return [];
    const children = node.children.flatMap((child) => this.#one(child, look.environment));
    return [...this.#made(node, { look, pseudo: "before" }), ...children, ...this.#made(node, { look, pseudo: "after" })];
  }

  #one(child: SourceNode, around: Environment): HtmlInside[] {
    if (isTag(child) && child.tag === "style") return [];
    const inside = isTag(child) ? this.of(child, around) : child;
    return inside === undefined ? [] : [inside];
  }

  /** What `::before` or `::after` puts in an element. */
  #made(node: TagNode, { look: { environment }, pseudo }: { look: HtmlLook; pseudo: "before" | "after" }): HtmlBox[] {
    const look = this.#making.styler.lookOf(node, { around: environment, pseudo });
    const content = look.strays.get("content");
    if (content === undefined || look.display === "none" || /^(?:none|normal)$/iu.test(textOfAll(content.parts))) return [];
    const text = this.#contentText(content);
    const { place } = content.declaration;
    const children = [{ text, place }];
    return [{ node: { tag: "span", attributes: new Map(), classes: classesIn(), children, parent: node, position: 0, place }, look, display: look.display, children }];
  }

  #contentText({ parts, declaration: { place, element, text } }: Stray): string {
    const texts = parts.flatMap((part) => (part.type === "String" ? [part.value] : []));
    if (texts.length < parts.length) this.#making.faults.add({ code: "style_value", place, element, property: "content", reason: `content is ${cut(text)}, and takes words in quotes, such as "→"` });
    return texts.join("");
  }
}

const blockified = (child: HtmlInside, isInFlex: boolean): HtmlInside =>
  isBox(child) && child.display === "inline" && child.node.tag !== "br" && (isInFlex || isPinned(child.look)) ? { ...child, display: "block" } : child;
