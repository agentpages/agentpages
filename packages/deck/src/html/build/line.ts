import { isInherited } from "../look/base.js";
import { type HtmlBox, type HtmlInside, isBlank, isBox, isWords } from "./boxes.js";
import { lookBeside, WORD_LOOK } from "./marks.js";

/** What an element says of its look that words do not have. */
export const boxLookOf = (box: HtmlBox): string[] =>
  Object.keys(lookBeside(box, { names: [...box.look.entries.keys()].filter((name) => !WORD_LOOK.includes(name) && !isInherited(name)), implied: {} }));

/** Whether something is words, or a block that is nothing but a line of them. */
export const isLine = (inside: HtmlInside): boolean =>
  !isBox(inside) || isWords(inside) || (inside.display === "block" && inside.children.every(isWords) && boxLookOf(inside).every((name) => name === "display"));

/** Words as the lines they stand in: each block is one of its own, and space alone is none. */
export const linesOf = (insides: readonly HtmlInside[]): HtmlInside[][] => {
  const lines: HtmlInside[][] = [[]];
  for (const inside of insides) {
    if (isWords(inside)) lines.at(-1)?.push(inside);
    else lines.push([inside], []);
  }
  return lines.filter((line) => !line.every(isBlank));
};
