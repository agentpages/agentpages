import { LINK_PATTERN } from "@agentpages/prose";
import type { SlideWords } from "../content.js";
import { cut } from "../faults/faults.js";
import type { Environment } from "../look/look.js";
import { attributeOf } from "../source/nodes.js";
import { type HtmlBox, type HtmlInside, isBox, isPre } from "./boxes.js";
import { type HtmlMaking, refuse } from "./making.js";
import { decorationOf, lookIn, type Marks, marksIn, marksOf } from "./marks.js";
import { flowed, type WordPiece, spaced } from "./pieces.js";
import { reportWords } from "./word-report.js";

/** Words in a line, as runs of one look. */
export class Wording {
  readonly #making: HtmlMaking;

  constructor(making: HtmlMaking) {
    this.#making = making;
  }

  /** The words of some elements, with the space between them as a browser shows it. */
  of(insides: readonly HtmlInside[], { around, marks = {} }: { around: Environment; marks?: Marks }): SlideWords[] {
    return flowed(insides.flatMap((inside) => this.#pieces(inside, { around, marks })));
  }

  /** The words of some lines, one under the other. */
  ofLines(lines: readonly HtmlInside[][], around: Environment): SlideWords[] {
    return flowed(
      lines.flatMap((line, at): WordPiece[] => {
        const pieces = this.of(line, { around }).map((words) => ({ words, isPre: true }));
        return at === 0 ? pieces : [{ words: { text: "\n" }, isPre: true }, ...pieces];
      }),
    );
  }

  /** What every word of an element has when the element is a link. */
  linkOf(box: HtmlBox): Marks {
    const { node } = box;
    const href = attributeOf(node, "href");
    if (href === undefined) return {};
    if (!LINK_PATTERN.test(href)) {
      refuse(this.#making, { node, code: "attribute_value", property: "href", reason: `href is "${cut(href)}", and takes an address that starts with https://, http://, mailto: or #` });
    }
    return { href, ...decorationOf(box) };
  }

  #pieces(inside: HtmlInside, { around, marks }: { around: Environment; marks: Marks }): WordPiece[] {
    if (!isBox(inside)) return [{ words: { ...marks, text: inside.text }, isPre: isPre(around) }];
    if (inside.node.tag === "br") return [{ words: { ...marks, text: "\n" }, isPre: true }];
    reportWords(this.#making, inside);
    const own = marksIn(marks, { ...marksOf(inside), ...this.linkOf(inside), look: lookIn(inside, marks.look) });
    const pieces = inside.children.flatMap((child) => this.#pieces(child, { around: inside.look.environment, marks: own }));
    return spaced(pieces, inside.look.entries);
  }
}
