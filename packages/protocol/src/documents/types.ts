/** What an op is about: quoted words, whole blocks, or the document. `within` is a block to look for the words in. */
export type DocTarget = { find: string; nth?: number; within?: string } | { blocks: string[] } | { root: true };

/** What an op writes. Markdown is read. Text is taken as it is. */
export type DocContent = { markdown: string } | { text: string };

export type DocOp =
  | { op: "insert"; at: DocTarget; side: "before" | "after" | "start" | "end"; content: DocContent }
  | { op: "replace"; target: DocTarget; content: DocContent; ifHash?: string | string[]; force?: boolean }
  | { op: "delete"; target: DocTarget; ifHash?: string | string[]; force?: boolean };

/** What to read: every block in a line, everything, one block with what it holds or its section, or where some words are. */
export type DocView = { kind: "outline" } | { kind: "document" } | { kind: "block"; id: string } | { kind: "search"; text: string };
