import * as v from "valibot";
import { OpIdSchema, PageIdSchema } from "../common/inputs.js";
import { QUOTE_PATTERN } from "../common/patterns.js";
import { closed, CountSchema, described, oneOf, type Raw, told } from "../common/schemas.js";
import { sealed } from "../common/seal.js";
import type { Schema } from "../common/validate.js";
import { listedOps } from "./listed-ops.js";
import type { DocEditParams, DocReadParams, DocTools } from "./tools.js";
import type { DocContent, DocOp, DocTarget, DocView } from "./types.js";

const words = (description: string): Raw<string> => described(v.string(), description);

const SoughtSchema: Raw<string> = told(v.pipe(v.string(), v.regex(QUOTE_PATTERN)), "words of the document, as they are there");

const BlockIdSchema: Raw<string> = told(v.string(), 'the id of a block, such as "k3f9a"');

const NthSchema: Raw<number> = told(v.pipe(CountSchema, v.minValue(1)), "a whole number from 1");

const TargetSchema: Raw<DocTarget> = oneOf("{ find, nth?, within? }, { blocks } or { root: true }", [
  closed({
    find: described(SoughtSchema, "Words of one block, quoted as they are."),
    nth: v.exactOptional(described(NthSchema, "Which one, from 1, when they are there more than once.")),
    within: v.exactOptional(described(BlockIdSchema, "The id of a block, or of the heading of a section, to look in.")),
  }),
  closed({ blocks: described(told(v.pipe(v.array(BlockIdSchema), v.minLength(1)), "a list of at least one id of a block, such as [\"k3f9a\"]"), "Ids of whole blocks, such as `k3f9a`.") }),
  closed({ root: described(v.literal(true), "The whole document.") }),
]);

const SaidSchema: Raw<string> = told(SoughtSchema, "text with at least one letter");

/** What an insert brings, which is never nothing. */
const BroughtSchema: Raw<DocContent> = oneOf("{ markdown } or { text }", [closed({ markdown: SaidSchema }), closed({ text: SaidSchema })]);

const ContentSchema: Raw<DocContent> = oneOf("{ markdown } or { text }", [
  closed({
    markdown: words("Headings, lists, tasks, quotes, code, links, `---`. `::pending[Risks: what could slip]` keeps a place for a section you write later."),
  }),
  closed({ text: words("Words in line. In a replace they keep the style of those they reword.") }),
]);

const guard = {
  ifHash: v.exactOptional(described(told(v.union([v.string(), v.array(v.string())]), "the hash of the block as you read it, or a list of one for each block"), "For whole blocks: the hash of each, as you read it.")),
  force: v.exactOptional(described(v.boolean(), "In place of `ifHash`: whatever the blocks hold now may go.")),
};

const SIDE = "The `end` of a heading is the end of its section.";

const op = <Name extends DocOp["op"], Fields extends v.ObjectEntries>(name: Name, fields: Fields): v.StrictObjectSchema<{ op: v.LiteralSchema<Name, undefined> } & Fields, v.ErrorMessage<v.StrictObjectIssue>> =>
  closed({ op: v.literal(name), ...fields }, ` in the op ${name}`);

const FormsSchema = v.variant("op", [
  op("insert", { at: TargetSchema, side: described(v.picklist(["before", "after", "start", "end"]), SIDE), content: BroughtSchema }),
  op("replace", { target: TargetSchema, content: ContentSchema, ...guard }),
  op("delete", { target: TargetSchema, ...guard }),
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
