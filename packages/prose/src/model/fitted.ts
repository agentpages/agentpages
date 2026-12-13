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

/** How many letters in a row go in each part, so that bringing back none of them takes more than so many bytes, and what it takes. */
const partsOf = (taken: readonly LetterRead[], most: number): { length: number; bytes: number }[] => {
  const parts: { length: number; bytes: number }[] = [];
  for (const weight of weightsOf(taken)) {
    const last = parts.at(-1);
    if (last === undefined || last.bytes + weight > most) parts.push({ length: 1, bytes: weight });
    else Object.assign(last, { length: last.length + 1, bytes: last.bytes + weight });
  }
  return parts;
};

/** What takes letters of a block out, in parts that an undo can bring back one by one. What is written at once stays so. */
export const cutToFit = (text: Y.Text, { write, taken, most }: { write: TextWrite; taken: readonly LetterRead[]; most: number }): TextWrite[] => {
  const { takes, block, whole } = write;
  if (takes === undefined || block === undefined || whole !== undefined || takes[1] < 2) return [write];
  const parts = partsOf(taken, most);
  block.bytes += bytesIn(parts) - write.bytes;
  return parts.flatMap(({ length, bytes }) => deleted(text, [takes[0], length]).map((part) => Object.assign(part, { bytes, block })));
};
