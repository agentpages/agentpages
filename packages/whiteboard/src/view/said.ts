import type { Board, BoardElement, BoardEnd, BoardGroup } from "@agentpages/board";

const SHAPES = { rect: "Box", ellipse: "Ellipse", diamond: "Diamond" } as const;

/** How much is said of what a line leads to. */
const MOST = 60;

const nameOf = (element: Exclude<BoardElement, BoardGroup>): string => {
  if (element.kind === "shape") return SHAPES[element.shape];
  if (element.kind === "line") return element.head === "none" ? "Line" : "Arrow";
  return { sticky: "Note", text: "Text", pen: "Drawing", picture: "Picture" }[element.kind];
};

const wordsIn = (element: BoardElement): string => {
  if ("text" in element) return element.text;
  return "alt" in element ? element.alt : "";
};

const named = (element: Exclude<BoardElement, BoardGroup>, words = wordsIn(element)): string => (words === "" ? nameOf(element) : `${nameOf(element)}: ${words}`);

const endIn = (board: Board, end: BoardEnd): string => {
  const element = "element" in end ? board.elements.get(end.element) : undefined;
  return element === undefined ? "a point" : inWords(board, element).slice(0, MOST);
};

/** An element in words, for who does not see the board. */
export const inWords = (board: Board, element: BoardElement): string => {
  if (element.kind === "group") return `Group of ${String(board.childrenOf(element.id).length)}`;
  if (element.kind !== "line") return named(element);
  const way = `${nameOf(element)} from ${endIn(board, element.from)} to ${endIn(board, element.to)}`;
  return element.text === "" ? way : `${way}. ${element.text}`;
};
