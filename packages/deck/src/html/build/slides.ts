import type { SlideWords } from "../content.js";
import { cut } from "../faults/faults.js";
import type { HtmlLook } from "../look/look.js";
import { isTag, type SourceNode, tagsIn, type TagNode } from "../source/nodes.js";
import type { Surroundings } from "../values/amount.js";
import { slideAttributesOf } from "./attributes.js";
import { Blocks } from "./blocks.js";
import { type HtmlBox, Boxes, type HtmlInside, isBlank, isBox, isDrawn, isWords } from "./boxes.js";
import { type DraftSlide, rebased } from "./draft.js";
import { type HtmlMaking, refuse, reportLook } from "./making.js";

type Canvas = Surroundings["canvas"];

/** Where a page puts its slides, which says nothing about a slide. */
const OF_PAGE = [
  "position", "left", "top", "right", "bottom", "z-index", "width", "height", "max-width", "min-height", "margin-top", "margin-right", "margin-bottom", "margin-left",
  "align-self", "flex-grow", "flex-shrink", "flex-basis", "grid-column",
] as const;

const PAGE_STRAYS = ["overflow", "overflow-x", "overflow-y", "max-height", "min-width", "aspect-ratio", "page-break-inside"];

/** Tags of a page that show nothing. */
const UNSEEN = new Set(["style", "meta"]);

/** What to do with a tag that is in no slide. */
const strayReason = (tag: string): string =>
  tag === "svg"
    ? "<svg> is in no slide. Put it in the <section> that shows it. Symbols and gradients go in the <defs> of each <svg> that uses them"
    : `<${tag}> is in no slide. Put each slide in a <section>, and beside those only a <style>`;

/** Notes are in an `<aside>` right in the slide that says nothing of its look. Any other is on the slide. */
const isNotes = (inside: HtmlInside): inside is HtmlBox => isBox(inside) && inside.node.tag === "aside" && inside.node.attributes.size === 0;

interface Section {
  node: TagNode;
  /** The looks of what it is in, the nearest first. */
  above: HtmlLook[];
}

/** Turns each `<section>` into a slide. */
export class Slides {
  readonly #making: HtmlMaking;
  readonly #boxes: Boxes;
  readonly #blocks: Blocks;
  readonly #canvas: Canvas;

  constructor(making: HtmlMaking, canvas: Canvas) {
    this.#making = making;
    this.#boxes = new Boxes(making);
    this.#blocks = new Blocks(making);
    this.#canvas = canvas;
  }

  in(body: TagNode): DraftSlide[] {
    const { styler } = this.#making;
    const page = body.parent && styler.lookOf(body.parent, { around: styler.outermost });
    const look = styler.lookOf(body, { around: page?.environment ?? styler.outermost });
    return this.#sections(body.children, [look, ...(page === undefined ? [] : [page])]).flatMap((section) => this.#slide(section));
  }

  #sections(nodes: readonly SourceNode[], above: HtmlLook[]): Section[] {
    return nodes.flatMap((node): Section[] => {
      if (!isTag(node)) return this.#loose(node);
      if (node.tag === "section") return [{ node, above }];
      if (UNSEEN.has(node.tag)) return [];
      if (node.tag === "title") return this.#title();
      if (!hasSection(node)) {
        refuse(this.#making, { node, code: "tag_unknown", reason: strayReason(node.tag) });
        return [];
      }
      const around = above[0]?.environment ?? this.#making.styler.outermost;
      return this.#sections(node.children, [this.#making.styler.lookOf(node, { around }), ...above]);
    });
  }

  #title(): [] {
    this.#making.notices.add("<title> is left out: it is no part of a slide. The deck has a title of its own.");
    return [];
  }

  #loose({ text, place }: Exclude<SourceNode, TagNode>): [] {
    if (text.trim() !== "") this.#making.faults.add({ code: "text_loose", place, element: "words", reason: `"${cut(text.trim())}" is in no slide. Put each slide in a <section>` });
    return [];
  }

  #slide({ node, above }: Section): DraftSlide[] {
    const { styler } = this.#making;
    const box = this.#boxes.of(node, above[0]?.environment ?? styler.outermost);
    if (box === undefined) return [];
    this.#checkSize(box.look);
    reportLook(this.#making, { look: box.look, without: PAGE_STRAYS });
    const look = onCanvas(withBackground(box.look, above));
    const dressed = rebased({ node, entries: look.entries, themed: "slide", tagLook: {}, around: look.around }, styler.outermost);
    const { children } = this.#blocks.heldBy({ ...box, look, children: box.children.filter((child) => !isNotes(child)) });
    return [{ ...dressed, attributes: slideAttributesOf(this.#making, node), children, notes: box.children.filter(isNotes).flatMap((aside) => this.#notes(aside)) }];
  }

  #checkSize({ entries }: HtmlLook): void {
    for (const name of ["width", "height"] as const) {
      const entry = entries.get(name);
      const size = `${String(this.#canvas[name])}px`;
      if (entry?.declaration === undefined || [size, "100%", "auto"].includes(entry.value)) continue;
      const { place, element, text } = entry.declaration;
      this.#making.faults.add({ code: "style_value", place, element, property: name, reason: `${name} is "${cut(text)}", and a slide of this deck is ${size}. Leave it out, and put what is smaller in a <div>` });
    }
  }

  /** The paragraphs of the notes. */
  #notes({ children, look }: HtmlBox): SlideWords[][] {
    let paragraph: HtmlInside[] = [];
    const paragraphs = [paragraph];
    for (const child of children) {
      if (isWords(child)) paragraph.push(child);
      else {
        paragraph = [];
        paragraphs.push(this.#paragraph(child), paragraph);
      }
    }
    return paragraphs.filter((one) => !one.every(isBlank)).map((one) => this.#blocks.wording.of(one, { around: look.environment }));
  }

  #paragraph(inside: HtmlInside): HtmlInside[] {
    if (!isBox(inside)) return [inside];
    if (!isDrawn(inside) && inside.children.every(isWords)) return inside.children;
    refuse(this.#making, { node: inside.node, code: "words_box", reason: "Notes are paragraphs of words: write <p> in the <aside>. For a box on the slide, use a <div>" });
    return [];
  }
}

const hasSection = ({ children }: TagNode): boolean => children.some((child) => isTag(child) && (child.tag === "section" || hasSection(child)));

/** A slide that says nothing of what is behind it shows what the page has there. */
const withBackground = (look: HtmlLook, above: readonly HtmlLook[]): HtmlLook => {
  if (look.entries.has("background")) return look;
  for (const { behind, entries } of above) {
    const entry = entries.get("background");
    if (entry !== undefined) return { ...look, behind, entries: new Map([...look.entries, ["background", { ...entry, isOwn: false }]]) };
  }
  return look;
};

const onCanvas = (look: HtmlLook): HtmlLook => {
  const entries = new Map(look.entries);
  for (const name of OF_PAGE) entries.delete(name);
  return { ...look, entries, isPositioned: true };
};

/** Elements that no slide is written around, on a slide that says nothing. */
export const wrapped = (making: HtmlMaking, body: TagNode): void => {
  for (const node of body.children) {
    if (isTag(node) && node.tag === "section") refuse(making, { node, code: "tag_unknown", reason: "<section> is a slide, and these go on one. Send what is in it, or put it beside a slide or in the deck" });
  }
  const section: TagNode = { tag: "section", attributes: new Map(), classes: [], children: body.children, parent: body, position: 1, place: body.place };
  for (const child of tagsIn(section)) child.parent = section;
  body.children = [section];
};
