import type * as Y from "yjs";
import type { LetterRead } from "./copies.js";
import { ITEM } from "./weight.js";
import { bytesIn, bytesOf, deleted, ENTRY, type TextWrite } from "./writing.js";

const isAfter = ({ client, clock }: Y.ID, last: Y.ID | undefined): boolean => last?.client === client && last.clock + 1 === clock;

/** What JSON puts around a text. */
const QUOTES = 2;

/** What it takes to bring back each of some letters in a row: what it says, and an item and an entry where it does not go on from the one before. */
const weightsOf = (taken: readonly LetterRead[]): number[] =>
  taken.map(({ id, letter }, at) => bytesOf(letter) - QUOTES + (isAfter(id, taken[at - 1]?.id) ? 0 : ITEM + ENTRY));

/** What takes letters of a block out, in parts that an undo can bring back one by one. What is written at once stays so. */
export const cutToFit = (text: Y.Text, { write, taken }: { write: TextWrite; taken: readonly LetterRead[] }): TextWrite[] => {
  const { takes, block, whole } = write;
  if (takes === undefined || block === undefined || whole !== undefined || takes[1] < 2) return [write];
  const parts = weightsOf(taken).flatMap((bytes) => deleted(text, [takes[0], 1]).map((part) => Object.assign(part, { bytes, block })));
  block.bytes += bytesIn(parts) - write.bytes;
  return parts;
};
