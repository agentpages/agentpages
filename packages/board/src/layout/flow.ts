import type { Board } from "../document/board.js";
import type { LayoutBox } from "./arrange.js";

interface Node {
  box: LayoutBox;
  index: number;
  layer: number;
  before: Node[];
  after: Node[];
}

const link = (from: Node | undefined, to: Node | undefined): void => {
  if (from !== undefined && to !== undefined && from.index < to.index) {
    from.after.push(to);
    to.before.push(from);
  }
};

const connect = ({ elements }: Board, nodes: Map<string, Node>): void => {
  for (const line of elements.values()) {
    if (line.kind !== "line" || line.head === "none" || !("element" in line.from) || !("element" in line.to)) continue;
    link(nodes.get(line.from.element), nodes.get(line.to.element));
  }
};

const order = (layers: Node[][], side: "before" | "after"): void => {
  const rank = (node: Node): number => node[side].length === 0 ? node.index : node[side].reduce((sum, other) => sum + other.index, 0) / node[side].length;
  for (const layer of layers) {
    layer.sort((a, b) => rank(a) - rank(b));
    layer.forEach((node, index) => { node.index = index; });
  }
};

export const layersOf = (board: Board, boxes: LayoutBox[]): LayoutBox[][] => {
  const nodes = new Map<string, Node>(boxes.map((box, index) => [box.id, { box, index, layer: 0, before: [], after: [] }]));
  connect(board, nodes);
  const layers: Node[][] = [];
  const alone: Node[] = [];
  for (const node of nodes.values()) {
    if (node.before.length === 0 && node.after.length === 0) alone.push(node);
    else (layers[node.layer] ??= []).push(node);
    for (const next of node.after) next.layer = Math.max(next.layer, node.layer + 1);
  }
  order(layers, "before");
  order(layers.toReversed(), "after");
  if (alone.length > 0) layers.push(alone);
  return layers.map((layer) => layer.map(({ box }) => box));
};
