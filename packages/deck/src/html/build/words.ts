import { LINK_PATTERN } from "@agentpages/prose";
import type { Style } from "../../properties/styles.js";
import type { SlideWords } from "../content.js";
import { cut } from "../faults/faults.js";
import type { Environment } from "../look/look.js";
import { attributeOf } from "../source/nodes.js";
import { type Box, type Inside, isBox, isPre } from "./boxes.js";
import { type Making, refuse } from "./making.js";
import { impliedBy, lookBeside, type Marks, marksOf, WORD_LOOK } from "./marks.js";
import { flowed, type Piece, spaced } from "./pieces.js";
import { reportWords } from "./word-report.js";

/** In what words of an element differ from those around the line: what its tag says takes the place of what was said around it. */
const lookIn = (box: Box, outer: Style = {}): Style => {
  const implied = impliedBy(box, marksOf(box));
  const kept = Object.entries(outer).filter(([name]) => !Object.hasOwn(implied, name));
  return { ...Object.fromEntries(kept), ...lookBeside(box, { names: WORD_LOOK, implied }) };
};

/** The marks of some words and those of an element in them, without a look that says nothing. */
const marksIn = (outer: Marks, inner: Marks): Marks => {
  const marks = { ...outer, ...inner };
  if (marks.look !== undefined && Object.keys(marks.look).length === 0) delete marks.look;
  return marks;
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
        const pieces = this.of(line, { around }).map((words) => ({ words, isPre: true }));
        return at === 0 ? pieces : [{ words: { text: "\n" }, isPre: true }, ...pieces];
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
    if (!isBox(inside)) return [{ words: { ...marks, text: inside.text }, isPre: isPre(around) }];
    if (inside.node.tag === "br") return [{ words: { ...marks, text: "\n" }, isPre: true }];
    reportWords(this.#making, inside);
    const own = marksIn(marks, { ...marksOf(inside), ...this.linkOf(inside), look: lookIn(inside, marks.look) });
    const pieces = inside.children.flatMap((child) => this.#pieces(child, { around: inside.look.environment, marks: own }));
    return spaced(pieces, inside.look.entries);
  }
}
