export { BODY, MAIN } from "@agentpages/protocol";

/** The root of the Yjs document of a live document that holds its blocks: a text. */
export const TEXT = "prose";

/** The root that says which letters are written again of which: a map. */
export const AGAIN = "again";

/** The root that says which letters have a mark that stays with them: a map. */
export const SPANS = "spans";

/** What names an atom or a span, in what is written of it. */
export const KIND = "kind";

/** The root that says how the document looks: a map. */
export const LOOK = "look";

/** All that the Yjs document of a live document holds. */
export const ROOTS: readonly string[] = [TEXT, AGAIN, SPANS, LOOK];
