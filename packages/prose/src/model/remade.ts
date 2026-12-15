import type * as Y from "yjs";
import { idsAt, type Rewritten } from "./again.js";
import { isChip } from "./chips.js";
import { sizeIn, type Token } from "./tokens.js";
import { noting, type TextWrite } from "./writing.js";

/** Tokens that take the place of others, and where the chips among them that are the same chip are noted. */
interface Put {
  at: number;
  gone: readonly Token[];
  come: readonly Token[];
  remade: Rewritten[];
}

const chipKindOf = (token: Token): string | null =>
  "letter" in token && typeof token.letter !== "string" && isChip(token.letter) ? token.letter.type.name : null;

/** The places of the chips that take the place of one of their kind: where that one stands, and where the new one does. */
const placesOf = ({ at, gone, come }: Put): [was: number, now: number][] =>
  gone.length === come.length
    ? come.flatMap((token, index): [number, number][] => {
        const kind = chipKindOf(token);
        const before = gone.slice(index, index + 1).map(chipKindOf)[0];
        return kind !== null && kind === before ? [[at + sizeIn(gone.slice(0, index)), at + sizeIn(come.slice(0, index))]] : [];
      })
    : [];

/**
 * Notes, around the writes that put tokens in the place of others, which chips are the ones they replace. Yjs cannot
 * change an atom, so two people who change one chip at once leave one chip only when both say it is that one.
 */
export const notingChips = (text: Y.Text, { put, writes }: { put: Put; writes: readonly TextWrite[] }): TextWrite[] => {
  const places = placesOf(put);
  if (places.length === 0) return [...writes];
  let old: Y.ID[];
  const before = (): void => { old = places.flatMap(([was]) => idsAt(text, [was, 1])); };
  const after = (): void => {
    const ids = places.flatMap(([, now]) => idsAt(text, [now, 1]));
    for (const [at, was] of old.entries()) for (const now of ids.slice(at, at + 1)) put.remade.push({ now, was });
  };
  return [noting(before), ...writes, noting(after)];
};
