import { cut } from "../faults/faults.js";
import type { Environment, HtmlLook } from "../look/look.js";
import { classesIn, isTag, type SourceNode, tagsIn, type TagNode } from "../source/nodes.js";
import type { Surroundings } from "../values/amount.js";
import { slideAttributesOf } from "./attributes.js";
import { Blocks } from "./blocks.js";
import { Boxes } from "./boxes.js";
import { type DraftSlide, rebased } from "./draft.js";
import { type HtmlMaking, refuse, reportLook, withoutStrays } from "./making.js";
import { isNotes, Notes } from "./notes.js";

type Canvas = Surroundings["canvas"];

/** Where a page puts its slides, which says nothing about a slide. */
const OF_PAGE = [
  "position", "left", "top", "right", "bottom", "z-index", "width", "height", "max-width", "min-height", "margin-top", "margin-right", "margin-bottom", "margin-left",
  "align-self", "flex-grow", "flex-shrink", "flex-basis", "grid-column",
] as const;

const PAGE_STRAYS = ["overflow", "overflow-x", "overflow-y", "max-height", "min-width", "aspect-ratio"];

/** Tags of a page that show nothing. */
const UNSEEN = new Set(["style", "meta"]);

/** What to do with a tag that is in no slide. */
const strayReason = (tag: string): string =>
  tag === "svg"
    ? "<svg> is in no slide. Put it in the <section> that shows it. Symbols and gradients go in the <defs> of each <svg> that uses them"
    : `<${tag}> is in no slide. Put each slide in a <section>, and beside those only a <style>`;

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
  readonly #notes: Notes;
  readonly #canvas: Canvas;

  constructor(making: HtmlMaking, canvas: Canvas) {
    this.#making = making;
    this.#boxes = new Boxes(making);
    this.#blocks = new Blocks(making);
    this.#notes = new Notes(making, this.#blocks.wording);
    this.#canvas = canvas;
  }

  in(body: TagNode): DraftSlide[] {
    return this.#sections(body.children, this.#looksTo(body)).flatMap((section) => this.#slide(section));
  }

  /** The looks of an element and of what it is in, the nearest first. */
  #looksTo(node: TagNode): HtmlLook[] {
    return this.#with(node, node.parent === undefined ? [] : this.#looksTo(node.parent));
  }

  #with(node: TagNode, above: HtmlLook[]): HtmlLook[] {
    return [this.#making.styler.lookOf(node, { around: this.#around(above) }), ...above];
  }

  #around([nearest]: readonly HtmlLook[]): Environment {
    return nearest?.environment ?? this.#making.styler.outermost;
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
      return this.#sections(node.children, this.#with(node, above));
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
    const box = this.#boxes.of(node, this.#around(above));
    if (box === undefined) return [];
    this.#checkSize(box.look);
    reportLook(this.#making, withoutStrays(box.look, PAGE_STRAYS));
    const look = onCanvas(withBackground(box.look, above));
    const dressed = rebased({ node, entries: look.entries, themed: "slide", tagLook: {}, around: look.around }, styler.outermost);
    const { children } = this.#blocks.heldBy({ ...box, look, children: box.children.filter((child) => !isNotes(child)) });
    return [{ ...dressed, node, attributes: slideAttributesOf(this.#making, node), children, notes: box.children.filter(isNotes).flatMap((aside) => this.#notes.in(aside)) }];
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
}

const hasSection = ({ children }: TagNode): boolean => children.some((child) => isTag(child) && (child.tag === "section" || hasSection(child)));

/** A slide that says nothing of what is behind it shows what the page has there. */
const withBackground = (look: HtmlLook, above: readonly HtmlLook[]): HtmlLook => {
  const behind = above.find(({ entries }) => entries.has("background"));
  if (look.entries.has("background") || behind === undefined) return look;
  const background = new Map([...behind.entries].filter(([name]) => name === "background"));
  return { ...look, behind: behind.behind, entries: new Map([...look.entries, ...background]) };
};

const onCanvas = (look: HtmlLook): HtmlLook => {
  const entries = new Map(look.entries);
  for (const name of OF_PAGE) entries.delete(name);
  return { ...look, entries, isPositioned: true };
};

/** Elements that no slide is written around, on a slide that says nothing. */
export const wrapped = (making: HtmlMaking, body: TagNode): void => {
  for (const node of tagsIn(body)) {
    if (node.tag === "section") refuse(making, { node, code: "tag_unknown", reason: "<section> is a slide, and these go on one. Send what is in it, or put it beside a slide or in the deck" });
  }
  const section: TagNode = { tag: "section", attributes: new Map(), classes: classesIn(), children: body.children, parent: body, position: 1, place: body.place };
  for (const child of tagsIn(section)) child.parent = section;
  body.children = [section];
};
