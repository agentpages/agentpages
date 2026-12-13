import { type BoardArrange, type BoardBox, MOST_COORDINATE } from "@agentpages/protocol";
import type { Board } from "../document/board.js";
import { layersOf } from "./flow.js";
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

const splitLayer = (layer: LayoutBox[]): LayoutBox[][] => {
  const strips: LayoutBox[][] = [];
  let width = 0;
  let strip: LayoutBox[] = [];
  for (const box of layer) {
    if (width > MOST_COORDINATE) {
      strips.push(strip);
      strip = [];
      width = 0;
    }
    strip.push(box);
    width += box.w + GAP;
  }
  return [...strips, strip];
};

const rows = (layers: LayoutBox[][], [space, gap]: [number, number]): void => {
  const width = Math.max(...layers.map((layer) => across(layer, gap)));
  let y = 0;
  for (const layer of layers) {
    const height = Math.max(...layer.map(({ h }) => h));
    let x = centre(width, across(layer, gap));
    for (const box of layer) {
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

const aligned = (boxes: LayoutBox[], [board, how]: [Board, Exclude<BoardArrange, { as: "tidy" | "grid" }>]): void => {
  const sideways = how.as === "flow" ? how.direction !== "down" : how.as === "column";
  if (sideways) boxes.forEach(transpose);
  if (how.as === "flow") rows(layersOf(board, boxes).flatMap(splitLayer), [how.gap ?? SPACE, GAP]);
  else rows([boxes], [0, how.gap ?? GAP]);
  if (sideways) boxes.forEach(transpose);
};

export const arrange = (boxes: LayoutBox[], [board, how]: [Board, BoardArrange]): void => {
  if (how.as === "tidy") tidy(boxes);
  else if (how.as === "grid") grid(boxes, how);
  else aligned(boxes, [board, how]);
};
