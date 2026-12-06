/** The collection that holds the blocks of a document. */
export const COLLECTION = "blocks";

/** The levels of a heading. */
export const LEVELS: readonly number[] = [1, 2, 3];

/** The kinds of list an item can be of. */
export const LISTS: readonly string[] = ["bullet", "ordered"];

/** What a link can point to. Any other scheme, `javascript:` above all, is not a link. */
export const LINK_PATTERN: RegExp = /^(https?:\/\/|mailto:)/u;

/** The longest index of a block. Those of an editor stay far below it. */
export const MAX_INDEX_LENGTH = 4096;
