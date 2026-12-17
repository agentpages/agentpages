import type * as Y from "yjs";
import type { Rewritten } from "./again.js";
import type { Hunk } from "./letters.js";
import { notingChips } from "./remade.js";
import { sizeIn, type Token } from "./tokens.js";
import { inserted, pairsOf, removed, restyled } from "./writes.js";
import type { TextWrite } from "./writing.js";

/** Tokens that begin at a place of a text, those that they are to be, and what differs. */
interface Changed {
  at: number;
  was: readonly Token[];
  now: readonly Token[];
  hunks: readonly Hunk[];
  /** The chips that take the place of one of their kind are noted here. */
  remade: Rewritten[];
}

/** What is written of tokens, when all but the hunks of them stays. */
export const hunksWritten = (text: Y.Text, { at, was, now, hunks, remade }: Changed): TextWrite[] => {
  let [wasAt, nowAt, place] = [0, 0, at];
  const writes: TextWrite[][] = [];
  for (const hunk of hunks) {
    const stays = pairsOf(now.slice(nowAt, hunk.now), [was, wasAt]);
    const [gone, come] = [was.slice(hunk.was, hunk.was + hunk.gone), now.slice(hunk.now, hunk.now + hunk.come)];
    const next = place + sizeIn(now.slice(nowAt, hunk.now));
    const put = [...removed(text, [next, gone]), ...inserted(text, [next, come])];
    writes.push(restyled(text, [place, stays]), notingChips(text, { put: { at: next, gone, come, remade }, writes: put }));
    [wasAt, nowAt, place] = [hunk.was + hunk.gone, hunk.now + hunk.come, next + sizeIn(come)];
  }
  writes.push(restyled(text, [place, pairsOf(now.slice(nowAt), [was, wasAt])]));
  return writes.flat();
};
