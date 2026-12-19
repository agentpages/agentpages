import { type HtmlBox, type HtmlInside, isBlank, isBox, isDrawn, isWords } from "./boxes.js";
import { lookBeside, WORD_LOOK } from "./marks.js";

/** What an element says of its look that words do not have. */
export const boxLookOf = (box: HtmlBox): string[] =>
  Object.keys(lookBeside(box, { names: [...box.look.entries.keys()].filter((name) => !WORD_LOOK.includes(name)), implied: {} }));

/** Whether something is words, or a block that is nothing but a line of them. */
export const isLine = (inside: HtmlInside): boolean =>
  !isBox(inside) || isWords(inside) || (inside.display === "block" && inside.children.every(isWords) && boxLookOf(inside).every((name) => name === "display"));

/** Whether something takes up no line: space alone, or an element with nothing in it. */
export const isNothing = (inside: HtmlInside): boolean => {
  if (!isBox(inside)) return isBlank(inside);
  return inside.node.tag !== "br" && !isDrawn(inside) && inside.children.every(isNothing);
};

/** Words as the lines they stand in: each block is one of its own. */
export const linesOf = (insides: readonly HtmlInside[]): HtmlInside[][] => {
  let line: HtmlInside[] = [];
  const lines = [line];
  for (const inside of insides) {
    if (isWords(inside)) line.push(inside);
    else {
      line = [];
      lines.push([inside], line);
    }
  }
  return lines.filter((one) => !one.every(isNothing));
};
