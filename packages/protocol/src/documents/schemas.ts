import * as v from "valibot";
import { QUOTE_PATTERN } from "../common/patterns.js";
import { closed, CountSchema, described, IdSchema, oneOf, type Raw, TimestampSchema, UuidSchema } from "../common/schemas.js";
import { exchange, sealed } from "../common/seal.js";
import type { ExchangeSchemas, Schema } from "../common/validate.js";
import { DOC_FORMATS, type DocTools } from "./tools.js";
import type {
  DocBlocks,
  DocColor,
  DocContent,
  DocEditing,
  DocExporting,
  DocNames,
  DocOp,
  DocPlaces,
  DocQuote,
  DocReading,
  DocSide,
  DocTarget,
  DocView,
} from "./types.js";
import { DOC_ALIGNS, DOC_COLORS, DOC_FONTS, DOC_KINDS, DOC_WIDTHS } from "./values.js";

const words = (description: string): Raw<string> => described(v.string(), description);

const quote = (description: string): Raw<string> => described(v.pipe(v.string(), v.regex(QUOTE_PATTERN)), description);

const QuoteSchema: Raw<DocQuote> = closed({
  find: quote("Words of one block, as they are, a chip by its label. Case, spacing and quote marks may differ."),
  nth: v.exactOptional(described(CountSchema, "Which one, from 1, when they repeat.")),
  all: v.exactOptional(described(v.literal(true), "Every place, instead of `nth`.")),
  within: v.exactOptional(words("The id of a block, or of a section's heading, to look in.")),
});

const BLOCKS = described(v.array(v.string()), "Block ids, such as `k3f9a`.");

const BlocksSchema: Raw<DocBlocks> = closed({ blocks: BLOCKS });

const PlacesSchema: Raw<DocPlaces> = closed({
  blocks: BLOCKS,
  row: v.exactOptional(described(CountSchema, "Cells of the table in `blocks`, from 1: a row, a column or both.")),
  col: v.exactOptional(CountSchema),
});

const TargetSchema: Raw<DocTarget> = oneOf("{ find, nth?, all?, within? }, { blocks, row?, col? } or { root: true }", [
  QuoteSchema,
  PlacesSchema,
  closed({ root: described(v.literal(true), "The whole document.") }),
]);

const MARKDOWN =
  "CommonMark, tasks, `[^1]`, pipe tables (`<br>` in a cell), `<u>`, `<mark color=\"green\">`, `<font color=\"red\">`, `<details><summary>` toggles, `::toc`, links to `#a-heading`, `::pending[Risks: what could slip]` for later. Chips: `:date[2026-09-29]`, `:mention[me]`, `:pick[Done]{enum=status}`, `:tab[Budget]`.";

const ContentSchema: Raw<DocContent> = oneOf("{ markdown } or { text }", [
  closed({ markdown: words(MARKDOWN) }),
  closed({ text: words("Words in line. A replace keeps their style.") }),
]);

const HASH = "For whole blocks, or deleting all words of one: the 8 digits read after each id. Refused if the block changed since.";

const guard = {
  ifHash: v.exactOptional(described(v.union([v.string(), v.array(v.string())]), HASH)),
  force: v.exactOptional(described(v.boolean(), "In place of `ifHash`: whatever they hold now may go.")),
};

const SIDE = "`end` of a heading is the end of its section, of an item the end of what it holds.";

const SideSchema: Raw<DocSide> = described(v.picklist(["before", "after", "start", "end"]), SIDE);

const attrs = {
  kind: v.exactOptional(described(v.picklist(DOC_KINDS), "What the blocks become, keeping ids and words.")),
  level: v.exactOptional(described(v.picklist([1, 2, 3, 4, 5, 6]), "Of a heading.")),
  checked: v.exactOptional(v.boolean()),
  start: v.exactOptional(described(CountSchema, "The first number of a numbered list.")),
  language: v.exactOptional(v.string()),
  align: v.exactOptional(v.picklist(DOC_ALIGNS)),
};

const ColorSchema: Raw<DocColor | false> = v.union([v.picklist(DOC_COLORS), v.literal(false)]);

const SPAN = "Columns of a cell: more than 1 merges, 1 splits.";

const cellAttrs = {
  color: v.exactOptional(described(ColorSchema, "Of cells.")),
  header: v.exactOptional(described(v.boolean(), "Whether the first row of a table is one.")),
  colspan: v.exactOptional(described(CountSchema, SPAN)),
  rowspan: v.exactOptional(CountSchema),
};

const look = {
  font: v.exactOptional(described(v.picklist(DOC_FONTS), "Of the document: target `root`.")),
  headingFont: v.exactOptional(v.picklist(DOC_FONTS)),
  width: v.exactOptional(described(v.union([v.picklist(DOC_WIDTHS), CountSchema]), "Or of a column, in pixels.")),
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
  closed({ op: v.literal("set"), target: TargetSchema, ...attrs, ...cellAttrs, ...look }),
  closed({ op: v.literal("format"), target: TargetSchema, ...styles }),
  closed({ op: v.literal("split"), target: QuoteSchema }),
  closed({ op: v.literal("join"), target: BlocksSchema }),
]);

const OpsSchema: Raw<DocOp[]> = v.array(OpSchema);

const kind = <K extends DocView["kind"]>(name: K, description: string): Raw<K> => described(v.literal(name), description);

const SinceSchema = closed({ kind: kind("since", "What changed after a revision."), revision: CountSchema });

const ViewSchema: Raw<DocView> = v.variant("kind", [
  closed({ kind: kind("outline", "Every block in one short line.") }),
  closed({ kind: kind("document", "Every block in full, as Markdown.") }),
  closed({ kind: kind("block", "One block with what is under it, or a heading's section."), id: v.string() }),
  closed({ kind: kind("search", "Where some words are, numbered for `nth`."), text: quote("The words.") }),
  closed({ kind: kind("tabs", "The tabs, by id.") }),
  SinceSchema,
]);

const ColorOfSchema: Raw<DocColor> = v.picklist(DOC_COLORS);

const NamesSchema: Raw<DocNames> = v.object({
  tabs: v.array(v.object({ id: IdSchema, name: v.string(), parent: v.exactOptional(IdSchema) })),
  enums: v.array(v.object({ id: IdSchema, name: v.string(), options: v.array(v.object({ id: v.string(), name: v.string(), color: v.exactOptional(ColorOfSchema) })) })),
  people: v.array(v.object({ id: v.string(), name: v.string() })),
  me: v.string(),
});

const PartsSchema: Raw<readonly Uint8Array[]> = v.array(v.instance(Uint8Array));

const ReadingSchema: Raw<DocReading> = v.pipe(
  v.object({ view: ViewSchema, names: NamesSchema, since: v.exactOptional(PartsSchema) }),
  v.check(({ view, since }) => (view.kind === "since") === (since !== undefined), "Expected since with a since view, and only then"),
);

/** An edit of the model `PROSE`: the ops of `doc_edit`, with the names they may use. */
export const DocEditingSchema: Schema<DocEditing> = sealed(v.object({ ops: OpsSchema, names: NamesSchema }));

/** A view of the model `PROSE`: the view of `doc_read`, with the names it shows. */
export const DocReadingSchema: Schema<DocReading> = sealed(ReadingSchema);

/** A file of the model `PROSE`: a format of `DOC_EXPORTS`, with the names its chips show and the time it tells. */
export const DocExportingSchema: Schema<DocExporting> = sealed(v.object({ format: v.picklist(DOC_FORMATS), names: NamesSchema, at: TimestampSchema }));

/** The parts of documents' tools that their JSON Schemas name once and refer to. */
export const DOC_DEFINITIONS: Record<string, Raw<unknown>> = { quote: QuoteSchema, blocks: BlocksSchema, target: TargetSchema, content: ContentSchema, side: SideSchema };

const TAB = v.exactOptional(described(v.string(), "Default `main`."));

export const DOC_TOOL_PARAMS: { readonly [T in keyof DocTools]: Raw<DocTools[T]["params"]> } = {
  doc_edit: v.object({ opId: UuidSchema, pageId: UuidSchema, tab: TAB, ops: OpsSchema }),
  doc_read: v.object({ pageId: UuidSchema, tab: TAB, revision: v.exactOptional(described(CountSchema, "The tab as it was then.")), view: ViewSchema }),
};

export const DOC_TOOL_SCHEMAS: ExchangeSchemas<DocTools> = {
  doc_edit: exchange(
    DOC_TOOL_PARAMS.doc_edit,
    v.object({ seq: CountSchema, revision: CountSchema, text: v.string(), notices: v.array(v.string()) }),
  ),
  doc_read: exchange(DOC_TOOL_PARAMS.doc_read, v.object({ revision: CountSchema, text: v.string() })),
};
