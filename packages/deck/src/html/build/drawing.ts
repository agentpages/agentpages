import { textOfAll } from "../css/nodes.js";
import { orUnfit, Unfit } from "../faults/unfit.js";
import { INITIAL } from "../look/base.js";
import { isIdle } from "../look/idle.js";
import type { Environment, Look } from "../look/look.js";
import { isTag, type TagNode } from "../source/nodes.js";
import { quoted, escaped } from "../write/escape.js";
import { type Making, refuse } from "./making.js";

/** What a drawing may be made of. */
const TAGS = new Set([
  "svg", "g", "defs", "title", "desc", "symbol", "use", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "tspan",
  "linearGradient", "radialGradient", "stop", "marker", "clipPath", "mask", "pattern",
]);

const LOOKS = [
  "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-dasharray", "stroke-dashoffset", "stroke-linecap", "stroke-linejoin",
  "stroke-miterlimit", "opacity", "clip-path", "clip-rule", "mask", "font-family", "font-size", "font-weight", "font-style", "text-anchor", "dominant-baseline",
  "letter-spacing", "stop-color", "stop-opacity", "marker-start", "marker-mid", "marker-end", "vector-effect", "paint-order", "visibility",
];

const ATTRIBUTES = new Set([
  ...LOOKS,
  "id", "viewBox", "preserveAspectRatio", "width", "height", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "fx", "fy", "d", "points", "transform",
  "dx", "dy", "rotate", "textLength", "offset", "gradientUnits", "gradientTransform", "spreadMethod", "markerWidth", "markerHeight", "refX", "refY", "orient", "markerUnits",
  "patternUnits", "patternTransform", "maskUnits", "clipPathUnits", "href", "xlink:href",
]);

/** What says nothing about the picture, or is said in another way. */
const DROPPED = /^(?:class|style|xmlns(?::.+)?|xml:space|data-.+|aria-.+|role|version|focusable)$/u;

const isOutside = (name: string, value: string): boolean => (name.endsWith("href") ? !value.trim().startsWith("#") : /url\(\s*['"]?(?!#)/iu.test(value));

const PX_ONLY = /^(-?[\d.]+)px$/u;

const drawn = (value: string): string => value.replace(PX_ONLY, "$1");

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
  readonly #making: Making;

  constructor(making: Making) {
    this.#making = making;
  }

  /** The source of a drawing. What its outer element looks like is the element's and not in it. */
  of(node: TagNode, look: Look): string {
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
    if (!TAGS.has(node.tag)) {
      refuse(this.#making, { node, code: "drawing_form", reason: `A drawing has no <${node.tag}>. There are: ${[...TAGS].join(", ")}` });
      return "";
    }
    const look = this.#making.styler.lookOf(node, { around });
    if (look.display === "none") return "";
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
    if (!ATTRIBUTES.has(name)) {
      refuse(this.#making, { node, code: "drawing_form", property: name, reason: `A drawing has no ${name}. Its look is in attributes such as ${LOOKS.slice(0, 12).join(", ")}` });
      return false;
    }
    if (!isOutside(name, value)) return true;
    refuse(this.#making, { node, code: "drawing_form", property: name, reason: `${name} leads out of the drawing. It takes only #id, of something in the same <svg>` });
    return false;
  }

  /** What CSS says with properties that a slide has too. */
  #entries(node: TagNode, { entries }: Look): [string, string][] {
    return [...entries].flatMap(([name, { value, declaration }]): [string, string][] => {
      if (declaration === undefined) return [];
      if (ATTRIBUTES.has(name)) return [[name, drawn(value)]];
      if (LOST.test(name) && value !== INITIAL[name]) this.#refuseLook(node, { name, declaration });
      return [];
    });
  }

  /** What CSS says with properties that only a drawing has. */
  #strays(node: TagNode, { look: { strays, misfits }, isOuter }: { look: Look; isOuter: boolean }): [string, string][] {
    for (const { name, declaration } of isOuter ? [] : misfits.filter((misfit) => LOST.test(misfit.name) || ATTRIBUTES.has(misfit.name))) this.#refuseLook(node, { name, declaration });
    return [...strays.values()].flatMap((stray): [string, string][] => {
      const { name, parts, declaration } = stray;
      const value = drawn(textOfAll(parts));
      if (LOOKS.includes(name) && !isOutside(name, value)) return [[name, value]];
      if (!IDLE.test(name) && !isIdle(stray)) this.#refuseLook(node, { name, declaration });
      return [];
    });
  }

  #refuseLook(node: TagNode, { name, declaration: { place, element } }: Pick<Look["misfits"][number], "name" | "declaration">): void {
    const instead = INSTEAD[name] ?? `There are ${LOOKS.join(", ")}`;
    refuse(this.#making, { node, code: "drawing_form", property: name, place, reason: `${name} of ${element} is not kept in a drawing. ${instead}` });
  }
}
