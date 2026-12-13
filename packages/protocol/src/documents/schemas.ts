import * as v from "valibot";
import { OpIdSchema, PageIdSchema } from "../common/inputs.js";
import { QUOTE_PATTERN } from "../common/patterns.js";
import { closed, CountSchema, described, oneOf, type Raw, told } from "../common/schemas.js";
import { sealed } from "../common/seal.js";
import type { Schema } from "../common/validate.js";
import { listedOps } from "./listed-ops.js";
import type { DocEditParams, DocReadParams, DocTools } from "./tools.js";
import type { DocBlocks, DocColor, DocContent, DocOp, DocPlaces, DocQuote, DocSide, DocTarget, DocView } from "./types.js";
import { DOC_ALIGNS, DOC_COLORS, DOC_FONTS, DOC_KINDS, DOC_WIDTHS } from "./values.js";

const words = (description: string): Raw<string> => described(v.string(), description);

const SoughtSchema: Raw<string> = told(v.pipe(v.string(), v.regex(QUOTE_PATTERN)), "words of the document, as they are there");

const BlockIdSchema: Raw<string> = told(v.string(), 'the id of a block, such as "k3f9a"');

const OrdinalSchema: Raw<number> = told(v.pipe(CountSchema, v.minValue(1)), "a whole number from 1");

const QuoteSchema: Raw<DocQuote> = closed({
  find: described(SoughtSchema, "Words of one block, quoted as they are."),
  nth: v.exactOptional(described(OrdinalSchema, "Which one, from 1, when they are there more than once.")),
  within: v.exactOptional(described(BlockIdSchema, "The id of a block, or of the heading of a section, to look in.")),
});

const BLOCKS = described(
  told(v.pipe(v.array(BlockIdSchema), v.minLength(1)), 'a list of at least one id of a block, such as ["k3f9a"]'),
  "Ids of whole blocks, such as `k3f9a`.",
);

const BlocksSchema: Raw<DocBlocks> = closed({ blocks: BLOCKS });

const PlacesSchema: Raw<DocPlaces> = closed({
  blocks: BLOCKS,
  row: v.exactOptional(described(OrdinalSchema, "With `row`, `col` or both, a row, a column or a cell of the table that `blocks` names, from 1.")),
  col: v.exactOptional(OrdinalSchema),
});

const TargetSchema: Raw<DocTarget> = oneOf("{ find, nth?, within? }, { blocks, row?, col? } or { root: true }", [
  QuoteSchema,
  PlacesSchema,
  closed({ root: described(v.literal(true), "The whole document.") }),
]);

const SaidSchema: Raw<string> = told(SoughtSchema, "text with at least one letter");

/** What an insert brings, which is never nothing. */
const BroughtSchema: Raw<DocContent> = oneOf("{ markdown } or { text }", [closed({ markdown: SaidSchema }), closed({ text: SaidSchema })]);

const MARKDOWN =
  "Headings, lists, tasks, quotes, code, links, `---`, `[^1]` footnotes, pipe tables. `::pending[Risks: what could slip]` keeps a place for a section you write later. The guide `styling` has the rest: colours, toggles, a table of contents.";

const ContentSchema: Raw<DocContent> = oneOf("{ markdown } or { text }", [
  closed({ markdown: words(MARKDOWN) }),
  closed({ text: words("Words in line. In a replace they keep the style of those they reword.") }),
]);

const guard = {
  ifHash: v.exactOptional(described(told(v.union([v.string(), v.array(v.string())]), "the hash of the block as you read it, or a list of one for each block"), "For whole blocks: the hash of each, as you read it.")),
  force: v.exactOptional(described(v.boolean(), "In place of `ifHash`: whatever the blocks hold now may go.")),
};

const SIDE = "The `end` of a heading is the end of its section.";

const SideSchema: Raw<DocSide> = described(v.picklist(["before", "after", "start", "end"]), SIDE);

const attrs = {
  kind: v.exactOptional(described(v.picklist(DOC_KINDS), "What the blocks become. They keep their ids, words and comments.")),
  level: v.exactOptional(described(v.picklist([1, 2, 3, 4, 5, 6]), "Of a heading.")),
  checked: v.exactOptional(v.boolean()),
  start: v.exactOptional(described(CountSchema, "The first number of a numbered list.")),
  language: v.exactOptional(v.string()),
  align: v.exactOptional(v.picklist(DOC_ALIGNS)),
};

const ColorSchema: Raw<DocColor | false> = told(v.union([v.picklist(DOC_COLORS), v.literal(false)]), `${DOC_COLORS.map((color) => `"${color}"`).join(", ")} or false`);

const SPAN = "How many columns a cell is in. More than 1 merges, 1 splits.";

const cellAttrs = {
  color: v.exactOptional(ColorSchema),
  header: v.exactOptional(described(v.boolean(), "Whether the first row of a table is one.")),
  colspan: v.exactOptional(described(OrdinalSchema, SPAN)),
  rowspan: v.exactOptional(OrdinalSchema),
};

const look = {
  font: v.exactOptional(described(v.picklist(DOC_FONTS), "Of the document, like `headingFont` and `width`: its target is `root`.")),
  headingFont: v.exactOptional(v.picklist(DOC_FONTS)),
  width: v.exactOptional(described(told(v.union([v.picklist(DOC_WIDTHS), CountSchema]), '"normal", "wide" or a whole number of pixels'), "Or of a column, in pixels.")),
};

const styles = {
  bold: v.exactOptional(described(v.boolean(), "Set with `true`, and taken away with `false`.")),
  italic: v.exactOptional(v.boolean()),
  underline: v.exactOptional(v.boolean()),
  strike: v.exactOptional(v.boolean()),
  code: v.exactOptional(v.boolean()),
  highlight: v.exactOptional(ColorSchema),
  color: v.exactOptional(described(ColorSchema, "Of words, and in a `set` of cells.")),
  link: v.exactOptional(described(told(v.union([v.string(), v.literal(false)]), "an address, # and the id of a heading, or false"), "An address, or `#` and the id of a heading.")),
};

const op = <Name extends DocOp["op"], Fields extends v.ObjectEntries>(name: Name, fields: Fields): v.StrictObjectSchema<{ op: v.LiteralSchema<Name, undefined> } & Fields, v.ErrorMessage<v.StrictObjectIssue>> =>
  closed({ op: v.literal(name), ...fields }, ` in the op ${name}`);

/** Of the forms that share a field, the last takes the most of it, as `listedOps` asks. */
const FormsSchema = v.variant("op", [
  op("insert", { at: TargetSchema, side: SideSchema, content: BroughtSchema }),
  op("split", { target: QuoteSchema }),
  op("join", { target: BlocksSchema }),
  op("move", { target: BlocksSchema, at: TargetSchema, side: SideSchema }),
  op("replace", { target: TargetSchema, content: ContentSchema, ...guard }),
  op("delete", { target: TargetSchema, ...guard }),
  op("set", { target: TargetSchema, ...attrs, ...cellAttrs, ...look }),
  op("format", { target: TargetSchema, ...styles }),
]);

const OpsSchema: Raw<DocOp[]> = v.array(FormsSchema);

const kind = <K extends DocView["kind"]>(name: K, description: string): Raw<K> => described(v.literal(name), description);

const ViewSchema: Raw<DocView> = v.variant("kind", [
  closed({ kind: kind("outline", "Every block in one short line.") }),
  closed({ kind: kind("document", "Every block in full, as Markdown.") }),
  closed({ kind: kind("block", "One block with what is under it, or the section of a heading."), id: BlockIdSchema }),
  closed({ kind: kind("search", "Where some words are, numbered for `nth`."), text: SoughtSchema }),
]);

/** The ops of `doc_edit`, which are the form of an edit of the model `PROSE`. */
export const DocOpsSchema: Schema<DocOp[]> = sealed(OpsSchema);

/** The view of `doc_read`, which is the form of a view of the model `PROSE`. */
export const DocViewSchema: Schema<DocView> = sealed(ViewSchema);

/** The parts that `doc_edit` has more than once, each once in its JSON Schema. */
export const DOC_EDIT_PARTS: Record<string, Raw<unknown>> = { target: TargetSchema };

const page = { pageId: PageIdSchema };

const request = { opId: OpIdSchema, ...page };

export const DocEditSchema: Raw<DocEditParams> = v.object({ ...request, ops: v.pipe(OpsSchema, v.minLength(1)) });

export const DocReadSchema: Raw<DocReadParams> = v.object({ ...page, view: ViewSchema });

export const DOC_TOOL_PARAMS: { readonly [T in keyof DocTools]: Raw<unknown> } = {
  doc_edit: v.object({ ...request, ops: listedOps(FormsSchema.options) }),
  doc_read: DocReadSchema,
};
