import type { Board } from "../document/board.js";
import { ancestors } from "../document/scene.js";
import type { BoardEnd } from "../elements/types.js";
import type { LayoutBox } from "./arrange.js";

interface Node {
  box: LayoutBox;
  index: number;
  layer: number;
  isMet: boolean;
  /** Whether what it leads to is being followed. */
  isOpen: boolean;
  /** What the lines from it lead to. */
  leads: Node[];
  /** The same without the lines that close a cycle, from either side. */
  before: Node[];
  after: Node[];
}

/** A line between two of some boxes, which have their index among them. */
export interface Edge {
  from: Node;
  to: Node;
  text: string;
}

/** Elements that stand beside each other, and the room between them and the next ones. */
export interface FlowLayer {
  boxes: LayoutBox[];
  space: number;
}

interface Flow {
  boxes: LayoutBox[];
  /** The room that lines with these words need. */
  spaceFor: (texts: string[]) => number;
}

const nodesOf = (boxes: LayoutBox[]): Map<string, Node> =>
  new Map(boxes.map((box, index) => [box.id, { box, index, layer: 0, isMet: false, isOpen: false, leads: [], before: [], after: [] }]));

const edgesIn = (board: Board, nodes: ReadonlyMap<string, Node>): Edge[] => {
  const nodeAt = (end: BoardEnd): Node | undefined =>
    "element" in end ? [end.element, ...ancestors(board, end.element)].flatMap((id) => nodes.get(id) ?? [])[0] : undefined;
  return [...board.elements.values()].flatMap((line) => {
    if (line.kind !== "line") return [];
    const [from, to] = [nodeAt(line.from), nodeAt(line.to)];
    return from === undefined || to === undefined || from === to ? [] : [{ from, to, text: line.text }];
  });
};

/** The lines between some boxes, or what those hold. */
export const edgesOf = (board: Board, boxes: LayoutBox[]): Edge[] => edgesIn(board, nodesOf(boxes));

const link = (from: Node, to: Node): void => {
  from.after.push(to);
  to.before.push(from);
};

interface Step {
  node: Node;
  leads: Iterator<Node, undefined>;
}

const entering = (node: Node): Step => {
  node.isMet = true;
  node.isOpen = true;
  return { node, leads: node.leads.values() };
};

/** Links all that the lines from a node lead to, depth first, but for a line that closes a cycle. Gives each after those it leads to. */
const follow = (start: Node): Node[] => {
  const done: Node[] = [];
  const path = [entering(start)];
  for (let step = path.at(-1); step !== undefined; step = path.at(-1)) {
    const { node, leads } = step;
    const { value: next } = leads.next();
    if (next === undefined) {
      node.isOpen = false;
      done.push(node);
      path.pop();
      continue;
    }
    if (next.isOpen) continue;
    link(node, next);
    if (!next.isMet) path.push(entering(next));
  }
  return done;
};

/** Puts each node one layer after the last of those that lead to it. Those that nothing leads to are followed first. */
const spread = (nodes: Node[], edges: Edge[]): void => {
  const led = new Set(edges.map(({ to }) => to));
  for (const { from, to } of edges) from.leads.push(to);
  const starts = [...nodes.filter((node) => !led.has(node)), ...nodes];
  const done = starts.flatMap((node) => (node.isMet ? [] : follow(node)));
  for (const node of done.toReversed()) {
    for (const next of node.after) next.layer = Math.max(next.layer, node.layer + 1);
  }
};

const order = (layers: Node[][], side: "before" | "after"): void => {
  const rank = (node: Node): number => node[side].length === 0 ? node.index : node[side].reduce((sum, other) => sum + other.index, 0) / node[side].length;
  for (const layer of layers) {
    layer.sort((a, b) => rank(a) - rank(b));
    layer.forEach((node, index) => { node.index = index; });
  }
};

/** The words of the lines between a layer and the next, by the index of the first. */
const textsIn = (edges: Edge[]): Map<number, string[]> => {
  const texts = new Map<number, string[]>();
  for (const { from, to, text } of edges) {
    if (Math.abs(from.layer - to.layer) !== 1) continue;
    const at = Math.min(from.layer, to.layer);
    const those = texts.get(at) ?? [];
    texts.set(at, those);
    those.push(text);
  }
  return texts;
};

/** The layers of a flow along the lines between some boxes. What no line leads to or from comes last. */
export const layersOf = (board: Board, { boxes, spaceFor }: Flow): FlowLayer[] => {
  const nodes = nodesOf(boxes);
  const edges = edgesIn(board, nodes);
  spread([...nodes.values()], edges);
  const isAlone = ({ before, after }: Node): boolean => before.length === 0 && after.length === 0;
  const layers: Node[][] = [];
  for (const node of nodes.values()) {
    if (!isAlone(node)) (layers[node.layer] ??= []).push(node);
  }
  order(layers, "before");
  order(layers.toReversed(), "after");
  const texts = textsIn(edges);
  const alone = [...nodes.values()].filter(isAlone);
  return [...layers, alone].map((layer, at) => ({ boxes: layer.map(({ box }) => box), space: spaceFor(texts.get(at) ?? []) }));
};
