import { attributesOf, ofWords } from "./attributes.js";
import { type HtmlBox, type HtmlInside, isFlex } from "./boxes.js";
import type { ElementDraft } from "./draft.js";
import { isLoneItem, isMarked } from "./lists.js";
import { type HtmlMaking, refuse, reportLook, uncut } from "./making.js";
import { inPaintOrder } from "./order.js";
import { draftOf, looseText } from "./parts.js";
import { escaped, isContainer, isEscaping, isHalfPinned, placedLook } from "./place.js";
import { type Readers, readersOf } from "./readers.js";
import { asBlock, boxesInLine, loneIn, runsIn } from "./runs.js";

/** An element, and what was in it that is pinned to something further out. */
interface Placed {
  draft: ElementDraft;
  outer: ElementDraft[];
}

interface Holding {
  children: ElementDraft[];
  outer: ElementDraft[];
}

const NO_MARK = "The mark of an <li> that holds a box, or that has a number and is in no list, is left out. Write the box beside the list, put the item in an <ol>, or write list-style: none.";

const isHolder = ({ node, look }: HtmlBox): boolean => isContainer(look) || node.tag === "shape";

/** Turns the elements of a slide, as HTML has them, into those that a slide holds. */
export class Blocks {
  readonly #making: HtmlMaking;
  readonly #readers: Readers;

  constructor(making: HtmlMaking) {
    this.#making = making;
    this.#readers = readersOf(making);
  }

  get wording(): Readers["wording"] {
    return this.#readers.wording;
  }

  /** What is in an element: boxes, and the words between them as texts of their own. */
  heldBy(box: HtmlBox): Holding {
    const found = this.#pieces(box).flatMap(({ draft, outer }) => [draft].concat(outer));
    const isInside = (draft: ElementDraft): boolean => isHolder(box) || !isEscaping(draft);
    const outer = found.flatMap((draft) => (isInside(draft) ? [] : [escaped(draft, box.look)]));
    return { children: [...this.#readers.pictures.behind(box), ...inPaintOrder(found.filter(isInside))], outer };
  }

  #pieces(box: HtmlBox): Placed[] {
    if (!isFlex(box)) for (const { node } of boxesInLine(box)) this.#refuseInLine(node);
    return runsIn(box, isFlex(box)).map((run) => ("box" in run ? this.#child(run.box, box) : this.#wordsBetween(run.words, box)));
  }

  #refuseInLine(node: HtmlBox["node"]): void {
    const reason = "It is a box in a line with others. Put them in a group with display: flex, align-items: center and a gap, and the words beside it in a <span>";
    refuse(this.#making, { node, code: "words_box", reason });
  }

  #wordsBetween(words: readonly HtmlInside[], parent: HtmlBox): Placed {
    const lone = loneIn(words, parent);
    if (lone !== undefined) return this.#placed(lone, false);
    const { environment } = parent.look;
    return { draft: looseText(environment, { words: this.wording.of(words, { around: environment }) }), outer: [] };
  }

  #child(box: HtmlBox, parent: HtmlBox): Placed {
    const isLaidOut = isFlex(parent);
    const placed = this.#placed(isLaidOut ? box : asBlock(box, parent), isLaidOut);
    if (!isHolder(parent) && isHalfPinned(placed.draft)) {
      const { tag } = parent.node;
      const reason = `It is pinned on one axis only, or sized in %, in a <${tag}> that is not positioned. Give it left or right and top or bottom, or put position: relative on the <${tag}>`;
      refuse(this.#making, { node: box.node, code: "place_unknown", reason });
    }
    return placed;
  }

  #placed(given: HtmlBox, isInFlex: boolean): Placed {
    const box = { ...given, look: placedLook(given.look, isInFlex) };
    const draft = this.#readers.wholes.of(box);
    return draft === undefined ? this.#flow(box) : { draft, outer: [] };
  }

  /** An element that holds no others: words, or the picture behind it. */
  #leaf(box: HtmlBox): ElementDraft | undefined {
    return this.#readers.texts.of(box) ?? this.#readers.pictures.of(box);
  }

  #reportMark(box: HtmlBox): void {
    if (isMarked(box) && !isLoneItem(box)) this.#making.notices.add(NO_MARK);
  }

  #flow(box: HtmlBox): Placed {
    const kind = box.node.tag === "shape" ? "shape" : "group";
    const draft = kind === "shape" ? undefined : this.#leaf(box);
    const attributes = attributesOf(this.#making, { node: box.node, kind, known: ofWords(box.node).filter(() => draft?.kind === "text") });
    reportLook(this.#making, draft === undefined ? box.look : uncut(box.look));
    this.#reportMark(box);
    if (draft !== undefined) return { draft: { ...draft, attributes: { ...draft.attributes, ...attributes } }, outer: [] };
    const { children, outer } = this.heldBy(box);
    return { draft: draftOf(box, { kind, attributes, children }), outer };
  }
}
