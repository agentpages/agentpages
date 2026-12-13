import type { Board } from "../document/board.js";
import { ancestors } from "../document/scene.js";
import type { BoardEnd } from "../elements/types.js";
import type { LayoutBox } from "./arrange.js";

interface Node {
  box: LayoutBox;
  index: number;
  layer: number;
  state: "new" | "open" | "done";
  /** What the lines from it lead to. */
  leads: Node[];
  /** The same without the lines that close a cycle, from either side. */
  before: Node[];
  after: Node[];
}

interface Edge {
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
  new Map(boxes.map((box, index) => [box.id, { box, index, layer: 0, state: "new", leads: [], before: [], after: [] }]));

const edgesIn = (board: Board, nodes: ReadonlyMap<string, Node>): Edge[] => {
  const nodeAt = (end: BoardEnd): Node | undefined =>
    "x" in end ? undefined : [end.element, ...ancestors(board, end.element)].flatMap((id) => nodes.get(id) ?? [])[0];
  return [...board.elements.values()].flatMap((line) => {
    if (line.kind !== "line") return [];
    const [from, to] = [nodeAt(line.from), nodeAt(line.to)];
    return from === undefined || to === undefined || from === to ? [] : [{ from, to, text: line.text }];
  });
};

const link = (from: Node, to: Node): void => {
  from.after.push(to);
  to.before.push(from);
};

interface Step {
  node: Node;
  leads: Iterator<Node, undefined>;
}

const entering = (node: Node): Step => {
  node.state = "open";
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
      node.state = "done";
      done.push(node);
      path.pop();
      continue;
    }
    if (next.state === "open") continue;
    link(node, next);
    if (next.state === "new") path.push(entering(next));
  }
  return done;
};

/** Puts each node one layer after the last of those that lead to it. Those that nothing leads to are followed first. */
const spread = (nodes: Node[], edges: Edge[]): void => {
  const led = new Set(edges.map(({ to }) => to));
  for (const { from, to } of edges) from.leads.push(to);
  const starts = [...nodes.filter((node) => !led.has(node)), ...nodes];
  const done = starts.flatMap((node) => (node.state === "new" ? follow(node) : []));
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

/** The words of the lines between each layer and the next. */
const textsIn = (layers: Node[][], edges: Edge[]): string[][] => {
  const texts = layers.map((): string[] => []);
  for (const { from, to, text } of edges) {
    if (text !== "" && Math.abs(from.layer - to.layer) === 1) texts[Math.min(from.layer, to.layer)]?.push(text);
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
  const spaces = textsIn(layers, edges).map(spaceFor);
  const alone = [...nodes.values()].filter(isAlone);
  return [...layers, ...(alone.length > 0 ? [alone] : [])].map((layer, at) => ({ boxes: layer.map(({ box }) => box), space: spaces[at] ?? spaceFor([]) }));
};
