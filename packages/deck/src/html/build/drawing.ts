import { textOfAll } from "../css/nodes.js";
import { DRAWING_LOOKS, DRAWING_TAGS, isDrawingName, isDrawingTag, leadsOutside } from "../drawing.js";
import { orUnfit, Unfit } from "../faults/unfit.js";
import { INITIAL } from "../look/base.js";
import { isIdle } from "../look/idle.js";
import type { Environment, HtmlLook } from "../look/look.js";
import { isTag, type TagNode } from "../source/nodes.js";
import { quoted, escaped } from "../write/escape.js";
import { type HtmlMaking, refuse, refuseMisfit, shownLook } from "./making.js";

/** What says nothing about the picture, or is said in another way. */
const DROPPED = /^(?:class|style|xmlns(?::.+)?|xml:space|data-.+|aria-.+|role|version|focusable)$/u;

const PX_ONLY = /^(-?[\d.]+)px$/u;

/** A value as an attribute has it, where a turn and a length are plain numbers. */
const drawn = (value: string): string => value.replace(PX_ONLY, "$1").replace(/^rotate\((-?[\d.]+)deg\)$/u, "rotate($1)");

/** Properties of a look that also change a drawing, and that none of its attributes is. Any other does nothing to it. */
const LOST = /^(?:transform|filter|mix-blend-mode|text-decoration.*)$/u;

/** Properties that no slide has and that do nothing to a drawing. */
const IDLE = /^(?:display|box-sizing|font-stretch|direction)$/u;

const INSTEAD: Readonly<Record<string, string>> = {
  transform: 'Write it as an attribute, such as transform="rotate(20 960 540)"',
  overflow: "A drawing is not cut at its box. To cut it, use a <clipPath>",
};

type Attributes = Map<string, string>;

/** Turns the elements of an `<svg>` into a drawing, whose look is in its attributes and not in CSS. */
export class Drawings {
  readonly #making: HtmlMaking;

  constructor(making: HtmlMaking) {
    this.#making = making;
  }

  /** The source of a drawing. What its outer element looks like is the element's and not in it. */
  of(node: TagNode, look: HtmlLook): string {
    const attributes = this.#written(node, look.environment);
    for (const name of ["id", "width", "height"]) attributes.delete(name);
    for (const [name, value] of this.#strays(node, { look, isOuter: true })) attributes.set(name, value);
    return this.#element(node, { attributes, around: look.environment });
  }

  #element(node: TagNode, { attributes, around }: { attributes: Attributes; around: Environment }): string {
    const written = [...attributes].map(([name, value]) => ` ${name}="${quoted(value)}"`).join("");
    const inner = node.children.map((child) => (isTag(child) ? this.#inner(child, around) : escaped(child.text))).join("");
    return inner === "" ? `<${node.tag}${written}/>` : `<${node.tag}${written}>${inner}</${node.tag}>`;
  }

  #inner(node: TagNode, around: Environment): string {
    if (node.tag === "style") return "";
    if (!isDrawingTag(node.tag)) {
      refuse(this.#making, { node, code: "drawing_form", reason: `A drawing has no <${node.tag}>. There are: ${DRAWING_TAGS.join(", ")}` });
      return "";
    }
    const look = shownLook(this.#making, { node, around });
    if (look === undefined) return "";
    const attributes = this.#written(node, look.environment);
    for (const [name, value] of [...this.#entries(node, look), ...this.#strays(node, { look, isOuter: false })]) attributes.set(name, value);
    return this.#element(node, { attributes, around: look.environment });
  }

  /** The attributes as they were written, with what their variables stand for. */
  #written(node: TagNode, { variables }: Environment): Attributes {
    const written: Attributes = new Map();
    for (const [name, { value }] of node.attributes) {
      if (DROPPED.test(name)) continue;
      const text = orUnfit(() => this.#making.styler.expanded(value, variables));
      if (text instanceof Unfit) refuse(this.#making, { node, code: text.code, property: name, reason: `${name}: ${text.message}` });
      else if (this.#isKept(node, { name, value: text })) written.set(name, text);
    }
    return written;
  }

  #isKept(node: TagNode, { name, value }: { name: string; value: string }): boolean {
    if (!isDrawingName(name)) {
      refuse(this.#making, { node, code: "drawing_form", property: name, reason: `A drawing has no ${name}. Its look is in attributes such as ${DRAWING_LOOKS.slice(0, 12).join(", ")}` });
      return false;
    }
    if (!leadsOutside(name, value)) return true;
    this.#refuseLead(node, name);
    return false;
  }

  #refuseLead(node: TagNode, name: string): void {
    const place = node.attributes.get(name)?.place ?? node.attributes.get("style")?.valuePlace;
    refuse(this.#making, { node, code: "drawing_form", property: name, ...(place && { place }), reason: `${name} leads out of the drawing. It takes only #id, of something in the same <svg>` });
  }

  /** What CSS says with properties that a slide has too. */
  #entries(node: TagNode, { entries }: HtmlLook): [string, string][] {
    return [...entries].flatMap(([name, { value, declaration }]): [string, string][] => {
      if (declaration === undefined) return [];
      if (isDrawingName(name)) return [[name, drawn(value)]];
      if (LOST.test(name) && value !== INITIAL[name]) this.#refuseLook(node, { name, declaration });
      return [];
    });
  }

  /** What CSS says with properties that only a drawing has. */
  #strays(node: TagNode, { look: { strays, misfits }, isOuter }: { look: HtmlLook; isOuter: boolean }): [string, string][] {
    for (const misfit of isOuter ? [] : misfits) {
      if (LOST.test(misfit.name)) this.#refuseLook(node, misfit);
      else if (isDrawingName(misfit.name)) refuseMisfit(this.#making, misfit);
    }
    return [...strays.values()].flatMap((stray): [string, string][] => {
      const { name, parts, declaration } = stray;
      const value = drawn(textOfAll(parts));
      if (DRAWING_LOOKS.includes(name) && !leadsOutside(name, value)) return [[name, value]];
      if (DRAWING_LOOKS.includes(name)) this.#refuseLead(node, name);
      else if (!IDLE.test(name) && !isIdle(stray)) this.#refuseLook(node, { name, declaration });
      return [];
    });
  }

  #refuseLook(node: TagNode, { name, declaration: { place, element } }: Pick<HtmlLook["misfits"][number], "name" | "declaration">): void {
    const instead = INSTEAD[name] ?? `There are ${DRAWING_LOOKS.join(", ")}`;
    refuse(this.#making, { node, code: "drawing_form", property: name, place, reason: `${name} of ${element} is not kept in a drawing. ${instead}` });
  }
}
