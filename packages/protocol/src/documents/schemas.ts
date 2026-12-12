import * as v from "valibot";
import { QUOTE_PATTERN } from "../common/patterns.js";
import { closed, CountSchema, described, oneOf, type Raw, UuidSchema } from "../common/schemas.js";
import { exchange, sealed } from "../common/seal.js";
import type { ExchangeSchemas, Schema } from "../common/validate.js";
import type { DocTools } from "./tools.js";
import type { DocBlocks, DocColor, DocContent, DocOp, DocPlaces, DocQuote, DocSide, DocTarget, DocView } from "./types.js";
import { DOC_ALIGNS, DOC_COLORS, DOC_FONTS, DOC_KINDS, DOC_WIDTHS } from "./values.js";

const words = (description: string): Raw<string> => described(v.string(), description);

const quote = (description: string): Raw<string> => described(v.pipe(v.string(), v.regex(QUOTE_PATTERN)), description);

const QuoteSchema: Raw<DocQuote> = closed({
  find: quote("Words of one block, quoted as they are. Case, spacing and quotation marks may differ."),
  nth: v.exactOptional(described(CountSchema, "Which of them, from 1, when the words are there more than once.")),
  within: v.exactOptional(words("The id of the block, or of the heading of the section, to look in.")),
});

const BLOCKS = described(v.array(v.string()), "Ids of whole blocks, such as `k3f9a`. An item takes the items under it along.");

const BlocksSchema: Raw<DocBlocks> = closed({ blocks: BLOCKS });

const PlacesSchema: Raw<DocPlaces> = closed({
  blocks: BLOCKS,
  row: v.exactOptional(described(CountSchema, "With `row` or `col`, the cells of the table that `blocks` is, from 1: a row, a column or a cell.")),
  col: v.exactOptional(CountSchema),
});

const TargetSchema: Raw<DocTarget> = oneOf("{ find, nth?, within? }, { blocks, row?, col? } or { root: true }", [
  QuoteSchema,
  PlacesSchema,
  closed({ root: described(v.literal(true), "The whole document.") }),
]);

const MARKDOWN =
  "Headings, lists, tasks, quotes, code, links, `---`, `[^1]` footnotes, pipe tables, with `<br>` in a cell. `<u>`, `<mark color=\"green\">`, `<font color=\"red\">`, `<details><summary>` for a toggle, `::toc` for a table of contents. A link to `#some-heading` goes to that heading. `::pending[Risks: what could slip]` keeps a place for a section you write later. `![alt](file:<id>)` is a picture. Code in chart, svg, csv, latex or mermaid is drawn: `types_get` doc says how.";

const ContentSchema: Raw<DocContent> = oneOf("{ markdown } or { text }", [
  closed({ markdown: words(MARKDOWN) }),
  closed({ text: words("Words as they are, in line. In a replace they keep the style of those they reword.") }),
]);

const HASH = "For whole blocks, and for deleting all the words of one: the 8 digits after the id of each, as you read them. Refused when they do not match the block as it is now.";

const guard = {
  ifHash: v.exactOptional(described(v.union([v.string(), v.array(v.string())]), HASH)),
  force: v.exactOptional(described(v.boolean(), "In place of `ifHash`: whatever the blocks hold now may go.")),
};

const SIDE =
  "Next to it, or inside: `end` of a heading is the end of its section, of an item the end of what is under it, of `root` the end of the document.";

const SideSchema: Raw<DocSide> = described(v.picklist(["before", "after", "start", "end"]), SIDE);

const attrs = {
  kind: v.exactOptional(described(v.picklist(DOC_KINDS), "What the blocks become. They keep their ids, words and comments.")),
  level: v.exactOptional(described(v.picklist([1, 2, 3, 4, 5, 6]), "Of a heading.")),
  checked: v.exactOptional(v.boolean()),
  start: v.exactOptional(described(CountSchema, "The first number of a numbered list.")),
  language: v.exactOptional(v.string()),
  align: v.exactOptional(v.picklist(DOC_ALIGNS)),
};

const ColorSchema: Raw<DocColor | false> = v.union([v.picklist(DOC_COLORS), v.literal(false)]);

const SPAN = "How many columns a cell is in. More than 1 merges, 1 splits.";

const cellAttrs = {
  color: v.exactOptional(described(ColorSchema, "Of cells.")),
  header: v.exactOptional(described(v.boolean(), "Whether the first row of a table is one.")),
  colspan: v.exactOptional(described(CountSchema, SPAN)),
  rowspan: v.exactOptional(CountSchema),
};

const pictureAttrs = {
  alt: v.exactOptional(described(v.string(), "Of a picture, what it shows.")),
  caption: v.exactOptional(v.string()),
};

const look = {
  font: v.exactOptional(described(v.picklist(DOC_FONTS), "Of the document, like `headingFont` and `width`: its target is `root`.")),
  headingFont: v.exactOptional(v.picklist(DOC_FONTS)),
  width: v.exactOptional(described(v.union([v.picklist(DOC_WIDTHS), CountSchema]), "Or of a column or a picture, in pixels.")),
};

const styles = {
  bold: v.exactOptional(described(v.boolean(), "`false` takes a style away.")),
  italic: v.exactOptional(v.boolean()),
  underline: v.exactOptional(v.boolean()),
  strike: v.exactOptional(v.boolean()),
  code: v.exactOptional(v.boolean()),
  highlight: v.exactOptional(ColorSchema),
  color: v.exactOptional(ColorSchema),
  link: v.exactOptional(described(v.union([v.string(), v.literal(false)]), "An address, or `#` and the id of a heading.")),
};

const OpSchema: Raw<DocOp> = v.variant("op", [
  closed({ op: v.literal("insert"), at: TargetSchema, side: SideSchema, content: ContentSchema }),
  closed({ op: v.literal("replace"), target: TargetSchema, content: ContentSchema, ...guard }),
  closed({ op: v.literal("delete"), target: TargetSchema, ...guard }),
  closed({ op: v.literal("move"), target: BlocksSchema, at: TargetSchema, side: SideSchema }),
  closed({ op: v.literal("set"), target: TargetSchema, ...attrs, ...cellAttrs, ...pictureAttrs, ...look }),
  closed({ op: v.literal("format"), target: TargetSchema, ...styles }),
  closed({ op: v.literal("split"), target: QuoteSchema }),
  closed({ op: v.literal("join"), target: BlocksSchema }),
]);

const OpsSchema: Raw<DocOp[]> = v.array(OpSchema);

const kind = <K extends DocView["kind"]>(name: K, description: string): Raw<K> => described(v.literal(name), description);

const ViewSchema: Raw<DocView> = v.variant("kind", [
  closed({ kind: kind("outline", "Every block in one short line.") }),
  closed({ kind: kind("document", "Every block in full, as Markdown.") }),
  closed({ kind: kind("block", "One block with what is under it, or the section of a heading."), id: v.string() }),
  closed({ kind: kind("search", "Where some words are, numbered for `nth`."), text: quote("The words.") }),
]);

/** The ops of `doc_edit`, which are the form of an edit of the model `PROSE`. */
export const DocOpsSchema: Schema<DocOp[]> = sealed(OpsSchema);

/** The view of `doc_read`, which is the form of a view of the model `PROSE`. */
export const DocViewSchema: Schema<DocView> = sealed(ViewSchema);

/** The parts of documents' tools that their JSON Schemas name once and refer to. */
export const DOC_DEFINITIONS: Record<string, Raw<unknown>> = { quote: QuoteSchema, blocks: BlocksSchema, target: TargetSchema, content: ContentSchema, side: SideSchema };

export const DOC_TOOL_PARAMS: { readonly [T in keyof DocTools]: Raw<DocTools[T]["params"]> } = {
  doc_edit: v.object({ opId: UuidSchema, pageId: UuidSchema, ops: OpsSchema }),
  doc_read: v.object({ pageId: UuidSchema, view: ViewSchema }),
};

export const DOC_TOOL_SCHEMAS: ExchangeSchemas<DocTools> = {
  doc_edit: exchange(
    DOC_TOOL_PARAMS.doc_edit,
    v.object({ seq: CountSchema, revision: CountSchema, text: v.string(), notices: v.array(v.string()) }),
  ),
  doc_read: exchange(DOC_TOOL_PARAMS.doc_read, v.object({ revision: CountSchema, text: v.string() })),
};
