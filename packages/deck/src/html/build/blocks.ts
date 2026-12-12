import type { ElementKind } from "../../elements/elements.js";
import type { ElementAttributes } from "../../properties/attributes.js";
import { THEMED_KINDS, type ThemedKind } from "../../theme/theme.js";
import { lookOfTag } from "../look/base.js";
import type { Entries, Environment } from "../look/look.js";
import { attributesOf, missingFile } from "./attributes.js";
import { behindOf, pictureEntries } from "./backing.js";
import { type Box, type Inside, isBlank, isBox, isFlex, isPre, isWords } from "./boxes.js";
import { chartOf } from "./chart.js";
import { type ElementDraft, type DraftContent, entriesOf } from "./draft.js";
import { Drawings } from "./drawing.js";
import { isList, Lists } from "./lists.js";
import { type Making, refuse, reportLook } from "./making.js";
import { inPaintOrder } from "./order.js";
import { escaped, isContainer, isEscaping, isHalfPinned, isRaised, placedLook } from "./place.js";
import { asBlock, isInLine, runsIn } from "./runs.js";
import { Tables } from "./tables.js";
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

type TextTag = NonNullable<ElementAttributes["tag"]>;

const TEXT_TAGS: Readonly<Record<string, TextTag>> = { h1: "h1", h2: "h2", h3: "h3", h4: "h3", h5: "h3", h6: "h3", p: "p", pre: "pre" };

const DRAWN: Readonly<Record<string, ElementKind>> = { img: "picture", video: "video", line: "line", frame: "frame" };

const isThemed = (kind: string): kind is ThemedKind => THEMED_KINDS.some((one) => one === kind);

interface Parts {
  kind: ElementKind;
  entries?: Entries;
  attributes?: ElementAttributes;
  children?: ElementDraft[];
  content?: DraftContent;
}

const draftOf = ({ node, look }: Box, { kind, entries = look.entries, attributes = {}, children = [], content }: Parts): ElementDraft => {
  const themed = attributes.tag ?? kind;
  return {
    node,
    entries: new Map(entries),
    themed: isThemed(themed) ? themed : undefined,
    tagLook: lookOfTag(themed),
    around: look.around,
    kind,
    attributes,
    children,
    content,
    isRaised: isRaised(look),
  };
};

/** Words that no element of their own holds. */
const looseText = (around: Environment, content: DraftContent): ElementDraft => ({
  node: undefined,
  entries: new Map(),
  themed: undefined,
  tagLook: {},
  around,
  kind: "text",
  attributes: {},
  children: [],
  content,
  isRaised: false,
});

const isHolder = ({ node, look }: Box): boolean => isContainer(look) || node.tag === "shape";

/** The words of a flex group that is nothing but one line of words: bare ones, or those of one `<span>` that says nothing. */
const lineIn = (kids: readonly Inside[]): readonly Inside[] | undefined => {
  const [only, ...more] = kids;
  if (more.length > 0) return undefined;
  if (only === undefined || !isBox(only) || only.node.tag === "br") return kids;
  return only.node.tag === "span" && only.node.attributes.size === 0 ? only.children : undefined;
};

/** Turns the elements of a slide, as HTML has them, into those that a slide holds. */
export class Blocks {
  readonly wording: Wording;
  readonly #making: Making;
  readonly #lists: Lists;
  readonly #tables: Tables;
  readonly #drawings: Drawings;

  constructor(making: Making) {
    this.#making = making;
    this.wording = new Wording(making);
    this.#lists = new Lists(making, this.wording);
    this.#tables = new Tables(making, this.wording);
    this.#drawings = new Drawings(making);
  }

  /** What is in an element: boxes, and the words between them as texts of their own. */
  heldBy(box: Box): Holding {
    const behind = behindOf(box.look).map((draft) => (draft.kind === "picture" ? { ...draft, attributes: this.#fileOf(box, String(draft.attributes.file)) } : draft));
    const children: ElementDraft[] = [];
    const outer: ElementDraft[] = [];
    for (const placed of this.#pieces(box)) {
      for (const draft of [placed.draft, ...placed.outer]) {
        if (isHolder(box) || !isEscaping(draft)) children.push(draft);
        else outer.push(escaped(draft, box.look));
      }
    }
    return { children: [...behind, ...inPaintOrder(children)], outer };
  }

  #pieces(box: Box): Placed[] {
    return runsIn(box, isFlex(box)).map((run) => ("box" in run ? this.#child(run.box, box) : this.#wordsBetween(run.words, box)));
  }

  /** One element of words that is as tall as its line is a text itself. Others stand in a text that is none of the HTML. */
  #wordsBetween(words: readonly Inside[], parent: Box): Placed {
    const [only, ...more] = words.filter((word) => !isBlank(word));
    if (only !== undefined && more.length === 0 && isBox(only) && isTall(only, parent)) return this.#placed({ ...only, display: "block" }, false);
    const { environment } = parent.look;
    return { draft: looseText(environment, { words: this.wording.of(words, { around: environment }) }), outer: [] };
  }

  #child(box: Box, parent: Box): Placed {
    const { node } = box;
    const isLaidOut = isFlex(parent);
    if (!isLaidOut && isInLine(box, parent)) {
      const reason = "It is a box in a line with others. Put them in a group with display: flex, align-items: center and a gap, and the words beside it in a <span>";
      refuse(this.#making, { node, code: "words_box", reason });
    }
    const placed = this.#placed(isLaidOut ? box : asBlock(box, parent), isLaidOut);
    if (!isHolder(parent) && isHalfPinned(placed.draft)) {
      const { tag } = parent.node;
      const reason = `It is pinned on one axis only, or sized in %, in a <${tag}> that is not positioned. Give it left or right and top or bottom, or put position: relative on the <${tag}>`;
      refuse(this.#making, { node, code: "place_unknown", reason });
    }
    return placed;
  }

  #placed(given: Box, isInFlex: boolean): Placed {
    const box = { ...given, look: placedLook(given.look, isInFlex) };
    const draft = this.#whole(box);
    return draft === undefined ? this.#flow(box) : { draft, outer: [] };
  }

  /** An element that holds no others, by its tag. */
  #whole(box: Box): ElementDraft | undefined {
    const { tag } = box.node;
    if (tag === "svg") return this.#drawing(box);
    if (tag === "chart") return this.#chart(box);
    if (tag === "table") return this.#table(box);
    const kind = DRAWN[tag];
    if (kind === undefined) return undefined;
    reportLook(this.#making, { look: box.look, without: ["overflow"] });
    return draftOf(box, { kind, attributes: this.#attributes(box, kind) });
  }

  #attributes({ node }: Box, kind: ElementKind): ElementAttributes {
    return attributesOf(this.#making, { node, kind, known: ["width", "height"] });
  }

  /** One that says neither its width nor its shape is as wide as a browser makes it. */
  #drawing(box: Box): ElementDraft {
    const { node, look } = box;
    reportLook(this.#making, { look: { ...look, strays: new Map() } });
    const attributes = attributesOf(this.#making, { node, kind: "drawing", known: [...node.attributes.keys()] });
    const isSized = look.entries.has("width") || node.attributes.has("viewBox");
    const entries = isSized ? look.entries : new Map([...look.entries, ...entriesOf({ width: "300px" })]);
    return draftOf(box, { kind: "drawing", entries, attributes, content: { svg: this.#drawings.of(node, look) } });
  }

  #chart(box: Box): ElementDraft {
    reportLook(this.#making, { look: box.look });
    const { spec, csv } = chartOf(this.#making, box.node);
    return draftOf(box, { kind: "chart", attributes: { ...spec, ...this.#attributes(box, "chart") }, content: { csv } });
  }

  #table(box: Box): ElementDraft {
    reportLook(this.#making, { look: box.look, without: ["overflow"] });
    return draftOf(box, { kind: "text", attributes: { tag: "table", ...this.#attributes(box, "text") }, content: { rows: this.#tables.rowsOf(box) } });
  }

  #flow(box: Box): Placed {
    const kind = box.node.tag === "shape" ? "shape" : "group";
    const attributes = attributesOf(this.#making, { node: box.node, kind });
    const draft = kind === "shape" ? undefined : (this.#text(box, attributes) ?? this.#picture(box, attributes));
    reportLook(this.#making, { look: box.look, without: draft === undefined ? [] : ["overflow"] });
    if (draft !== undefined) return { draft, outer: [] };
    const { children, outer } = this.heldBy(box);
    return { draft: draftOf(box, { kind, attributes, children }), outer };
  }

  /** An element that holds only words, as a text. */
  #text(box: Box, attributes: ElementAttributes): ElementDraft | undefined {
    const { node, look } = box;
    if (isList(box)) return this.#list(box, attributes);
    const tag = TEXT_TAGS[node.tag];
    const kids = box.children.filter((child) => isPre(look.environment) || !isBlank(child));
    const isBare = kids.length === 0 && tag === undefined;
    const line = isFlex(box) ? lineIn(kids) : kids;
    if (isBare || line === undefined || look.behind.length > 0 || !line.every(isWords) || /^[uo]l$/u.test(node.tag)) return undefined;
    const words = this.wording.of(line, { around: look.environment, marks: this.wording.linkOf(box) });
    return draftOf(box, { kind: "text", attributes: { ...(tag !== undefined && { tag }), ...attributes }, content: { words } });
  }

  #list(box: Box, attributes: ElementAttributes): ElementDraft {
    const { entries } = box.look;
    const gap = entries.has("row-gap") ? undefined : this.#lists.gapOf(box);
    const spaced: Entries = new Map(entries);
    if (gap !== undefined) spaced.set("row-gap", gap);
    const tag = box.node.tag === "ol" ? "ol" : "ul";
    return draftOf(box, { kind: "text", entries: spaced, attributes: { tag, ...attributes }, content: { items: this.#lists.itemsOf(box) } });
  }

  /** An element that is nothing but the picture behind it. */
  #picture(box: Box, attributes: ElementAttributes): ElementDraft | undefined {
    const picture = box.children.every(isBlank) ? pictureEntries(box.look) : undefined;
    return picture && draftOf(box, { kind: "picture", entries: picture.entries, attributes: { ...attributes, ...this.#fileOf(box, picture.source) } });
  }

  #fileOf({ node, look }: Box, source: string): { file: string } {
    const id = source.replace(/^file:/u, "");
    if (!source.startsWith("file:") || !this.#making.files.has(id)) missingFile(this.#making, { node, property: "background", id: source, place: look.entries.get("background")?.declaration?.place });
    return { file: id };
  }
}
