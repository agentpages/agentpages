import { LINK_PATTERN } from "@agentpages/prose";
import type { Style, StyleName } from "../../properties/styles.js";
import type { SlideWords } from "../content.js";
import { cut } from "../faults/faults.js";
import { INITIAL, isInherited } from "../look/base.js";
import type { Environment } from "../look/look.js";
import { baseIn } from "../look/environment.js";
import { attributeOf } from "../source/nodes.js";
import { numberText } from "../values/amount.js";
import { reportAttributes } from "./attributes.js";
import { type Box, type Inside, isBox, isPre } from "./boxes.js";
import { type Making, refuse, reportLook } from "./making.js";
import { flowed, type Piece } from "./pieces.js";

/** What words in a line may look like. */
export const WORD_LOOK: readonly StyleName[] = [
  "color", "font-family", "font-size", "font-weight", "font-style", "font-variant-numeric", "line-height", "letter-spacing", "text-transform", "white-space",
  "background", "text-decoration", "text-decoration-color", "text-decoration-thickness",
];

/** What makes a box of words, which no line of words has. */
const BOX_LOOK: readonly StyleName[] = [
  "padding-top", "padding-right", "padding-bottom", "padding-left", "border-top", "border-right", "border-bottom", "border-left",
  "box-shadow", "opacity", "filter", "mix-blend-mode", "vertical-align", "left", "top", "right", "bottom",
];

type Marks = Omit<SlideWords, "text">;

const MARKS: Readonly<Record<string, Marks>> = {
  b: { bold: true },
  strong: { bold: true },
  i: { italic: true },
  em: { italic: true },
  cite: { italic: true },
  dfn: { italic: true },
  var: { italic: true },
  u: { underline: true },
  ins: { underline: true },
  s: { strike: true },
  del: { strike: true },
  code: { code: true },
  kbd: { code: true },
  samp: { code: true },
  sup: { script: "super" },
  sub: { script: "sub" },
};

const isBold = (weight: string): boolean => Number(weight) >= 600;

/** What a tag makes of its words. A `<b>` that is not bold and an `<i>` that does not lean are only a look. */
const marksOf = ({ node: { tag }, look: { entries } }: Box): Marks => {
  const marks = MARKS[tag] ?? {};
  if (marks.bold === true && !isBold(entries.get("font-weight")?.value ?? "")) return {};
  return marks.italic === true && entries.get("font-style")?.value !== "italic" ? {} : marks;
};

const isLink = ({ tag, attributes }: Box["node"]): boolean => tag === "a" && attributes.has("href");

/** What the marks of a tag say of its look, which is then not said again. */
const impliedBy = (box: Box, marks: Marks): Style => {
  const isMarked = Object.keys(marks).length > 0 || isLink(box.node);
  return isMarked ? baseIn(box.look.tagLook, box.look.around) : {};
};

/** In what an element differs from the words around it. */
export const lookBeside = ({ look: { entries, around } }: { look: Pick<Box["look"], "entries" | "around"> }, { names, implied }: { names: readonly StyleName[]; implied: Style }): Style => {
  const style: Style = {};
  for (const name of names) {
    const entry = entries.get(name);
    const given = implied[name] ?? (isInherited(name) ? around.inherited[name] : INITIAL[name]);
    if (entry !== undefined && (entry.isOwn || entry.value !== given)) style[name] = entry.value;
  }
  return style;
};

/** Words in a line, as runs of one look. */
export class Wording {
  readonly #making: Making;

  constructor(making: Making) {
    this.#making = making;
  }

  /** The words of some elements, with the space between them as a browser shows it. */
  of(insides: readonly Inside[], { around, marks = {} }: { around: Environment; marks?: Marks }): SlideWords[] {
    return flowed(insides.flatMap((inside) => this.#pieces(inside, { around, marks })));
  }

  /** The words of some lines, one under the other. */
  ofLines(lines: readonly Inside[][], around: Environment): SlideWords[] {
    return flowed(
      lines.flatMap((line, at): Piece[] => {
        const words = this.of(line, { around }).map((run) => ({ ...run, isPre: true }));
        return at === 0 ? words : [{ text: "\n", isPre: true }, ...words];
      }),
    );
  }

  /** What every word of an element has when the element is a link. */
  linkOf({ node }: Box): Marks {
    const href = node.tag === "a" ? attributeOf(node, "href") : undefined;
    if (href === undefined) return {};
    if (!LINK_PATTERN.test(href)) {
      refuse(this.#making, { node, code: "attribute_value", property: "href", reason: `href is "${cut(href)}", and takes an address that starts with https://, http://, mailto: or #` });
    }
    return { href };
  }

  #pieces(inside: Inside, { around, marks }: { around: Environment; marks: Marks }): Piece[] {
    if (!isBox(inside)) return [{ ...marks, text: inside.text, isPre: isPre(around) }];
    if (inside.node.tag === "br") return [{ ...marks, text: "\n", isPre: true }];
    this.#report(inside);
    const look = { ...marks.look, ...lookBeside(inside, { names: WORD_LOOK, implied: impliedBy(inside, marksOf(inside)) }) };
    const { look: _, ...outer } = marks;
    const own: Marks = { ...outer, ...marksOf(inside), ...this.linkOf(inside), ...(Object.keys(look).length > 0 && { look }) };
    const pieces = inside.children.flatMap((child) => this.#pieces(child, { around: inside.look.environment, marks: own }));
    return spaced(pieces, inside);
  }

  #report(box: Box): void {
    reportLook(this.#making, { look: box.look });
    reportAttributes(this.#making, { node: box.node, known: box.node.tag === "a" ? ["href", "target", "rel"] : [] });
    for (const name of BOX_LOOK) {
      const entry = box.look.entries.get(name);
      if (entry === undefined || entry.value === INITIAL[name] || entry.declaration === undefined) continue;
      const { place, element, text, name: property } = entry.declaration;
      const reason = `${property}: ${cut(text)} makes a box of words in a line. Words take a colour, a font, a size, a weight, a spacing and a background. For a box, put it and the words beside it in a group with display: flex and a gap`;
      this.#making.faults.add({ code: "words_box", place, element, property, reason });
    }
  }
}

const pxOf = (value: string | undefined): number => (value?.endsWith("px") === true ? Number.parseFloat(value) : 0);

const withMargin = (piece: Piece | undefined, { name, margin }: { name: "margin-left" | "margin-right"; margin: number }): void => {
  if (piece === undefined || margin === 0) return;
  piece.look = { ...piece.look, [name]: `${numberText(pxOf(piece.look?.[name]) + margin)}px` };
};

/** The space before and after an element is that of its first words and of its last. */
const spaced = (pieces: Piece[], { look: { entries } }: Box): Piece[] => {
  withMargin(pieces[0], { name: "margin-left", margin: pxOf(entries.get("margin-left")?.value) });
  withMargin(pieces.at(-1), { name: "margin-right", margin: pxOf(entries.get("margin-right")?.value) });
  return pieces;
};

/** About how many px tall a line is. `normal` is a little more than the size of the font. */
const heightOf = ({ inherited }: Environment): number => {
  const [leading, size] = [inherited["line-height"], pxOf(inherited["font-size"])];
  if (leading.endsWith("px")) return pxOf(leading);
  return size * (leading === "normal" ? 1.37 : Number(leading));
};

/** Whether an element of words fills the line it is in, or says more of its look than words in a line can. */
export const isTall = ({ node, look }: Box, parent: Box): boolean => {
  if (node.tag === "br") return false;
  const isOnlyWords = [...look.entries].every(([name, { value }]) => WORD_LOOK.includes(name) || value === INITIAL[name]);
  return !isOnlyWords || heightOf(look.environment) >= heightOf(parent.look.environment);
};
