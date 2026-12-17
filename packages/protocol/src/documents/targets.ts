import * as v from "valibot";
import { QUOTE_PATTERN } from "../common/patterns.js";
import { closed, CountSchema, described, oneOf, type Raw, told } from "../common/schemas.js";
import { LettersSchema } from "./letters.js";
import type { DocAnchor, DocBlocks, DocPlaces, DocQuote } from "./types.js";

export const SoughtSchema: Raw<string> = told(v.pipe(v.string(), v.regex(QUOTE_PATTERN)), "words of the document, as they are there");

export const BlockIdSchema: Raw<string> = told(v.string(), 'the id of a block, such as "k3f9a"');

export const TabSchema: Raw<string> = told(v.string(), 'the id of a tab, as the view "tabs" of doc_read lists it, such as "main"');

export const OrdinalSchema: Raw<number> = told(v.pipe(CountSchema, v.minValue(1)), "a whole number from 1");

export const QuoteSchema: Raw<DocQuote> = closed({
  find: described(SoughtSchema, "Words of one block, quoted as they are, a chip by what it shows."),
  nth: v.exactOptional(described(OrdinalSchema, "Which one, from 1, when they are there more than once.")),
  all: v.exactOptional(described(v.literal(true), "Every place they are, in place of `nth`.")),
  within: v.exactOptional(described(BlockIdSchema, "The id of a block, or of the heading of a section, to look in.")),
});

const BLOCKS = described(
  told(v.pipe(v.array(BlockIdSchema), v.minLength(1)), 'a list of at least one id of a block, such as ["k3f9a"]'),
  "Ids of whole blocks, such as `k3f9a`.",
);

export const BlocksSchema: Raw<DocBlocks> = closed({ blocks: BLOCKS });

export const PlacesSchema: Raw<DocPlaces> = closed({
  blocks: BLOCKS,
  row: v.exactOptional(described(OrdinalSchema, "With `row`, `col` or both, a row, a column or a cell of the table that `blocks` names, from 1.")),
  col: v.exactOptional(OrdinalSchema),
});

/** What a comment is on. */
export const AnchorSchema: Raw<DocAnchor> = oneOf("{ find, nth?, within? }, { blocks, row?, col? } of one block or cell, or { chars }", [QuoteSchema, PlacesSchema, LettersSchema]);
