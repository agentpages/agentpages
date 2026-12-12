import type { ElementAttributes } from "../../properties/attributes.js";
import { attributesOf, missingFile } from "./attributes.js";
import { behindOf, pictureEntries } from "./backing.js";
import { type Box, type Inside, isBlank, isBox, isFlex } from "./boxes.js";
import type { ElementDraft } from "./draft.js";
import { Lists } from "./lists.js";
import { type Making, refuse, reportLook } from "./making.js";
import { inPaintOrder } from "./order.js";
import { draftOf, looseText } from "./parts.js";
import { escaped, isContainer, isEscaping, isHalfPinned, placedLook } from "./place.js";
import { asBlock, boxesInLine, runsIn } from "./runs.js";
import { Tables } from "./tables.js";
import { Texts } from "./texts.js";
import { Wholes } from "./wholes.js";
import { isTall, Wording } from "./words.js";

/** An element, and what was in it that is pinned to something further out. */
interface Placed {
  draft: ElementDraft;
  outer: ElementDraft[];
}

interface Holding {
  children: ElementDraft[];
  outer: ElementDraft[];
}

const isHolder = ({ node, look }: Box): boolean => isContainer(look) || node.tag === "shape";

/** Turns the elements of a slide, as HTML has them, into those that a slide holds. */
export class Blocks {
  readonly wording: Wording;
  readonly #making: Making;
  readonly #texts: Texts;
  readonly #wholes: Wholes;

  constructor(making: Making) {
    this.#making = making;
    this.wording = new Wording(making);
    this.#texts = new Texts(this.wording, new Lists(making, this.wording));
    this.#wholes = new Wholes(making, new Tables(making, this.wording));
  }

  /** What is in an element: boxes, and the words between them as texts of their own. */
  heldBy(box: Box): Holding {
    const found = this.#pieces(box).flatMap(({ draft, outer }) => [draft, ...outer]);
    const isInside = (draft: ElementDraft): boolean => isHolder(box) || !isEscaping(draft);
    const outer = found.filter((draft) => !isInside(draft)).map((draft) => escaped(draft, box.look));
    return { children: [...this.#behind(box), ...inPaintOrder(found.filter(isInside))], outer };
  }

  #behind(box: Box): ElementDraft[] {
    const behind = behindOf(box.look);
    for (const { attributes } of behind) if (attributes.file !== undefined) attributes.file = this.#fileOf(box, attributes.file);
    return behind;
  }

  #pieces(box: Box): Placed[] {
    if (!isFlex(box)) for (const { node } of boxesInLine(box)) this.#refuseInLine(node);
    return runsIn(box, isFlex(box)).map((run) => ("box" in run ? this.#child(run.box, box) : this.#wordsBetween(run.words, box)));
  }

  #refuseInLine(node: Box["node"]): void {
    const reason = "It is a box in a line with others. Put them in a group with display: flex, align-items: center and a gap, and the words beside it in a <span>";
    refuse(this.#making, { node, code: "words_box", reason });
  }

  /** One element of words that is as tall as its line is a text itself. Others stand in a text that is none of the HTML. */
  #wordsBetween(words: readonly Inside[], parent: Box): Placed {
    const [only, ...more] = words.filter((word) => !isBlank(word));
    if (only !== undefined && more.length === 0 && isBox(only) && isTall(only, parent)) return this.#placed({ ...only, display: "block" }, false);
    const { environment } = parent.look;
    return { draft: looseText(environment, { words: this.wording.of(words, { around: environment }) }), outer: [] };
  }

  #child(box: Box, parent: Box): Placed {
    const isLaidOut = isFlex(parent);
    const placed = this.#placed(isLaidOut ? box : asBlock(box, parent), isLaidOut);
    if (!isHolder(parent) && isHalfPinned(placed.draft)) {
      const { tag } = parent.node;
      const reason = `It is pinned on one axis only, or sized in %, in a <${tag}> that is not positioned. Give it left or right and top or bottom, or put position: relative on the <${tag}>`;
      refuse(this.#making, { node: box.node, code: "place_unknown", reason });
    }
    return placed;
  }

  #placed(given: Box, isInFlex: boolean): Placed {
    const box = { ...given, look: placedLook(given.look, isInFlex) };
    const draft = this.#wholes.of(box);
    return draft === undefined ? this.#flow(box) : { draft, outer: [] };
  }

  #flow(box: Box): Placed {
    const kind = box.node.tag === "shape" ? "shape" : "group";
    const attributes = attributesOf(this.#making, { node: box.node, kind });
    const draft = kind === "shape" ? undefined : (this.#texts.of(box, attributes) ?? this.#picture(box, attributes));
    reportLook(this.#making, { look: box.look, without: draft === undefined ? [] : ["overflow"] });
    if (draft !== undefined) return { draft, outer: [] };
    const { children, outer } = this.heldBy(box);
    return { draft: draftOf(box, { kind, attributes, children }), outer };
  }

  /** An element that is nothing but the picture behind it. */
  #picture(box: Box, attributes: ElementAttributes): ElementDraft | undefined {
    const picture = box.children.every(isBlank) ? pictureEntries(box.look) : undefined;
    return picture && draftOf(box, { kind: "picture", entries: picture.entries, attributes: { ...attributes, file: this.#fileOf(box, picture.source) } });
  }

  #fileOf({ node, look }: Box, source: string): string {
    const id = source.replace(/^file:/u, "");
    if (!source.startsWith("file:") || !this.#making.files.has(id)) missingFile(this.#making, { node, property: "background", id: source, place: look.entries.get("background")?.declaration?.place });
    return id;
  }
}
