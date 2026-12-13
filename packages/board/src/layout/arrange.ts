import { type BoardArrange, type BoardBox, MOST_COORDINATE } from "@agentpages/protocol";
import type { Board } from "../document/board.js";
import { lineRoom } from "../geometry/words.js";
import { type Edge, edgesOf, type FlowLayer, layersOf } from "./flow.js";
import { tidy } from "./tidy.js";

export interface LayoutBox extends BoardBox {
  id: string;
  origin: BoardBox;
}

export const GAP = 40;
export const SPACE = 80;

const centre = (span: number, size: number): number => Math.round((span - size) / 2);

interface Between {
  gap: number | undefined;
  /** 0 for a gap across, 1 for one down. */
  side: 0 | 1;
  /** Whether what has these indexes is on either side of such a gap. */
  isBetween: (one: number, other: number) => boolean;
}

/** The gap, or as much as the words of the lines that cross one need. */
const gapFor = (edges: Edge[], { gap = GAP, side, isBetween }: Between): number =>
  Math.max(gap, ...edges.filter(({ from, to }) => isBetween(from.index, to.index)).map(({ text }) => lineRoom(text)[side]));

const isNext = (one: number, other: number): boolean => Math.abs(one - other) === 1;

const grid = (boxes: LayoutBox[], [board, { columns = Math.ceil(Math.sqrt(boxes.length)), gap }]: [Board, Extract<BoardArrange, { as: "grid" }>]): void => {
  const edges = edgesOf(board, boxes);
  const rowOf = (index: number): number => Math.floor(index / columns);
  const right = gapFor(edges, { gap, side: 0, isBetween: (one, other) => isNext(one, other) && rowOf(one) === rowOf(other) });
  const down = gapFor(edges, { gap, side: 1, isBetween: (one, other) => isNext(rowOf(one), rowOf(other)) });
  const width = Math.max(...boxes.map(({ w }) => w));
  const height = Math.max(...boxes.map(({ h }) => h));
  boxes.forEach((box, index) => {
    box.x = (index % columns) * (width + right) + centre(width, box.w);
    box.y = rowOf(index) * (height + down) + centre(height, box.h);
  });
};

/** How wide some boxes are beside each other, with a gap after each. */
const across = (boxes: LayoutBox[], gap: number): number => boxes.reduce((total, { w }) => total + w + gap, 0);

const splitLayer = ({ boxes, space }: FlowLayer): FlowLayer[] => {
  const strips: LayoutBox[][] = [];
  let width = 0;
  let strip: LayoutBox[] = [];
  for (const box of boxes) {
    if (width > MOST_COORDINATE) {
      strips.push(strip);
      strip = [];
      width = 0;
    }
    strip.push(box);
    width += box.w + GAP;
  }
  return [...strips, strip].map((part) => ({ boxes: part, space }));
};

const rows = (layers: FlowLayer[], gap: number): void => {
  let y = 0;
  for (const { boxes, space } of layers) {
    const height = Math.max(...boxes.map(({ h }) => h));
    let x = centre(0, across(boxes, gap));
    for (const box of boxes) {
      box.x = x;
      box.y = y + centre(height, box.h);
      x += box.w + gap;
    }
    y += height + space;
  }
};

const transpose = (box: LayoutBox): void => {
  [box.w, box.h] = [box.h, box.w];
  [box.x, box.y] = [box.y, box.x];
};

type Along = Extract<BoardArrange, { as: "flow" }>;

/** The layers of a flow, with the gap between two, or as much as the words of the lines there need. */
const flowing = (boxes: LayoutBox[], [board, { direction, gap }]: [Board, Along]): FlowLayer[] => {
  const side = direction === "down" ? 1 : 0;
  const spaceFor = (texts: string[]): number => Math.max(gap ?? SPACE, ...texts.map((text) => lineRoom(text)[side]));
  return layersOf(board, { boxes, spaceFor }).flatMap(splitLayer);
};

const aligned = (boxes: LayoutBox[], [board, how]: [Board, Exclude<BoardArrange, { as: "tidy" | "grid" }>]): void => {
  const sideways = how.as === "flow" ? how.direction !== "down" : how.as === "column";
  if (sideways) boxes.forEach(transpose);
  if (how.as === "flow") rows(flowing(boxes, [board, how]), GAP);
  else rows([{ boxes, space: 0 }], gapFor(edgesOf(board, boxes), { gap: how.gap, side: how.as === "column" ? 1 : 0, isBetween: isNext }));
  if (sideways) boxes.forEach(transpose);
};

export const arrange = (boxes: LayoutBox[], [board, how]: [Board, BoardArrange]): void => {
  if (how.as === "tidy") tidy(boxes);
  else if (how.as === "grid") grid(boxes, [board, how]);
  else aligned(boxes, [board, how]);
};
