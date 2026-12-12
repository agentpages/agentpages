import { type CssPart, textOfAll, wordOf } from "../css/nodes.js";
import { Unfit } from "../faults/faults.js";
import { amountText, type Surroundings } from "./amount.js";

const ACROSS: Readonly<Record<string, string>> = { left: "0%", right: "100%", center: "50%" };
const DOWN: Readonly<Record<string, string>> = { top: "0%", bottom: "100%", center: "50%" };

const isOnly = (word: string | undefined, { one, other }: { one: typeof ACROSS; other: typeof ACROSS }): boolean => word !== undefined && word in one && !(word in other);

const offsetText = (part: CssPart, { words, around }: { words: typeof ACROSS; around: Surroundings }): string => {
  const text = words[wordOf(part) ?? ""] ?? amountText(part, around);
  if (text === undefined) throw new Unfit(`"${textOfAll([part])}" is no place`);
  return text === "0" ? "0px" : text;
};

const MIDDLE: CssPart = { type: "Identifier", name: "center" };

/** A place as two of px or %, across and down. Throws `Unfit`. */
export const positionText = (parts: readonly CssPart[], around: Surroundings): string => {
  const [first, second = MIDDLE, ...more] = parts;
  if (first === undefined || more.length > 0) throw new Unfit(`"${textOfAll(parts)}" is no place across and one down`);
  const isTurned = isOnly(wordOf(first), { one: DOWN, other: ACROSS }) || isOnly(wordOf(second), { one: ACROSS, other: DOWN });
  const [across, down] = isTurned ? [second, first] : [first, second];
  return `${offsetText(across, { words: ACROSS, around })} ${offsetText(down, { words: DOWN, around })}`;
};
