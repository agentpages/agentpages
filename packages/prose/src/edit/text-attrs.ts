import type { DocAttrs, DocKind, DocOp } from "@agentpages/protocol";

type Asked = Omit<Extract<DocOp, { op: "set" }>, "op" | "target">;

/** The attributes that are of one kind of block, which makes a block one. */
const KINDS: readonly [name: "level" | "checked" | "start" | "language", of: DocKind][] = [
  ["level", "heading"],
  ["checked", "check"],
  ["start", "ordered"],
  ["language", "code"],
];

const OF_PICTURE = "of a picture. Send the id of one, or write the words as a paragraph";

const OF_CELL = "of a cell. Send the id of its table in `blocks`, with `row` and `col`";

/** What has the attributes that text has not, and what to send instead. */
const ELSEWHERE: readonly [name: "alt" | "caption" | "color" | "header" | "colspan" | "rowspan", where: string][] = [
  ["alt", OF_PICTURE],
  ["caption", OF_PICTURE],
  ["color", "of cells. Colour words with the op `format`"],
  ["header", "of a table. Send its id in `blocks`"],
  ["colspan", OF_CELL],
  ["rowspan", OF_CELL],
];

/** The kind that blocks become by what is asked, or none where they keep theirs. */
export const kindIn = (asked: DocAttrs): DocKind | undefined => asked.kind ?? KINDS.find(([name]) => asked[name] !== undefined)?.[1];

/** What is wrong with what is asked of blocks of text: what they have not, or not as the kind they become. */
export const strayIn = (asked: Asked): string | undefined => {
  const kind = kindIn(asked);
  const elsewhere = ELSEWHERE.find(([name]) => asked[name] !== undefined);
  if (elsewhere !== undefined) return `Text has no \`${elsewhere[0]}\`, which is ${elsewhere[1]}.`;
  const other = KINDS.find(([name, of]) => asked[name] !== undefined && of !== kind);
  return other && `\`${other[0]}\` is of the kind "${other[1]}", and the blocks become "${String(kind)}". Leave out one of the two.`;
};
