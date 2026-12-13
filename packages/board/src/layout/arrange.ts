import { type BoardArrange, type BoardBox, MOST_COORDINATE } from "@agentpages/protocol";
import type { Board } from "../document/board.js";
import { labelSize } from "../geometry/words.js";
import { type FlowLayer, layersOf } from "./flow.js";
import { tidy } from "./tidy.js";

export interface LayoutBox extends BoardBox {
  id: string;
  origin: BoardBox;
}

export const GAP = 40;
export const SPACE = 80;

const centre = (span: number, size: number): number => Math.round((span - size) / 2);

const grid = (boxes: LayoutBox[], { columns = Math.ceil(Math.sqrt(boxes.length)), gap = GAP }: Extract<BoardArrange, { as: "grid" }>): void => {
  const width = Math.max(...boxes.map(({ w }) => w));
  const height = Math.max(...boxes.map(({ h }) => h));
  boxes.forEach((box, index) => {
    box.x = (index % columns) * (width + gap) + centre(width, box.w);
    box.y = Math.floor(index / columns) * (height + gap) + centre(height, box.h);
  });
};

const across = (boxes: LayoutBox[], gap: number): number => boxes.reduce((total, { w }) => total + w + gap, -gap);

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
  const width = Math.max(...layers.map(({ boxes }) => across(boxes, gap)));
  let y = 0;
  for (const { boxes, space } of layers) {
    const height = Math.max(...boxes.map(({ h }) => h));
    let x = centre(width, across(boxes, gap));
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

/** The layers of a flow, with as much room between two as the words of the lines there need, unless the gap is given. */
const flowing = (boxes: LayoutBox[], [board, { direction, gap }]: [Board, Along]): FlowLayer[] => {
  const side = direction === "down" ? 1 : 0;
  const spaceFor = (texts: string[]): number => gap ?? Math.max(SPACE, ...texts.map((text) => labelSize(text)[side] + GAP));
  return layersOf(board, { boxes, spaceFor }).flatMap(splitLayer);
};

const aligned = (boxes: LayoutBox[], [board, how]: [Board, Exclude<BoardArrange, { as: "tidy" | "grid" }>]): void => {
  const sideways = how.as === "flow" ? how.direction !== "down" : how.as === "column";
  if (sideways) boxes.forEach(transpose);
  if (how.as === "flow") rows(flowing(boxes, [board, how]), GAP);
  else rows([{ boxes, space: 0 }], how.gap ?? GAP);
  if (sideways) boxes.forEach(transpose);
};

export const arrange = (boxes: LayoutBox[], [board, how]: [Board, BoardArrange]): void => {
  if (how.as === "tidy") tidy(boxes);
  else if (how.as === "grid") grid(boxes, how);
  else aligned(boxes, [board, how]);
};
