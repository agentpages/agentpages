import type { ElementKind } from "../../elements/elements.js";
import type { ElementAttributes } from "../../properties/attributes.js";
import { attributesOf } from "./attributes.js";
import type { HtmlBox } from "./boxes.js";
import { chartOf } from "./chart.js";
import { type ElementDraft, entriesOf } from "./draft.js";
import { Drawings } from "./drawing.js";
import { type HtmlMaking, reportLook, uncut } from "./making.js";
import { draftOf } from "./parts.js";
import type { Tables } from "./tables.js";

const DRAWN: Readonly<Record<string, ElementKind>> = { img: "picture", video: "video", line: "line", frame: "frame" };

/** Those whose tag takes no `width` and `height`, which CSS gives them. */
const UNSIZED: ReadonlySet<ElementKind> = new Set(["line", "chart"]);

/** Reads the elements that hold no others: pictures, drawings, charts, tables and their like. */
export class Wholes {
  readonly #making: HtmlMaking;
  readonly #tables: Tables;
  readonly #drawings: Drawings;

  constructor(making: HtmlMaking, tables: Tables) {
    this.#making = making;
    this.#tables = tables;
    this.#drawings = new Drawings(making);
  }

  /** Such an element, or nothing when its tag is none of theirs. */
  of(box: HtmlBox): ElementDraft | undefined {
    const { tag } = box.node;
    if (tag === "svg") return this.#drawing(box);
    if (tag === "chart") return this.#chart(box);
    if (tag === "table") return this.#table(box);
    const kind = DRAWN[tag];
    if (kind === undefined) return undefined;
    reportLook(this.#making, uncut(box.look));
    const attributes = this.#attributes(box, kind);
    for (const name of ["from", "to"] as const) {
      const end = attributes[name];
      if (end !== undefined && "element" in end) this.#making.ends.push({ node: box.node, name, id: end.element });
    }
    return draftOf(box, { kind, attributes });
  }

  #attributes({ node }: HtmlBox, kind: ElementKind): ElementAttributes {
    return attributesOf(this.#making, { node, kind, known: UNSIZED.has(kind) ? [] : ["width", "height"] });
  }

  /** One that says neither its width nor its shape is as wide as a browser makes it. */
  #drawing(box: HtmlBox): ElementDraft {
    const { node, look } = box;
    reportLook(this.#making, { ...look, strays: new Map() });
    const attributes = attributesOf(this.#making, { node, kind: "drawing", known: [...node.attributes.keys()] });
    const isSized = look.entries.has("width") || node.attributes.has("viewBox");
    const entries = isSized ? look.entries : new Map([...look.entries, ...entriesOf({ width: "300px" })]);
    return draftOf(box, { kind: "drawing", entries, attributes, content: { svg: this.#drawings.of(node, look) } });
  }

  #chart(box: HtmlBox): ElementDraft {
    reportLook(this.#making, box.look);
    const chart = chartOf(this.#making, box);
    return draftOf(box, { kind: "chart", attributes: { ...chart?.spec, ...this.#attributes(box, "chart") }, content: chart && { csv: chart.csv } });
  }

  #table(box: HtmlBox): ElementDraft {
    reportLook(this.#making, uncut(box.look));
    return draftOf(box, { kind: "text", attributes: { tag: "table", ...this.#attributes(box, "text") }, content: { rows: this.#tables.rowsOf(box) } });
  }
}
