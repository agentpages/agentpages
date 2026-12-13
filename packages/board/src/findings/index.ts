import type { BoardBox } from "@agentpages/protocol";
import type { BoardScene } from "../document/scene.js";
import { boxAround } from "../geometry/box.js";
import { touches } from "../geometry/intersection.js";

interface Branch {
  box: BoardBox;
  common: BoardBox | undefined;
  remaining: number;
  children: (Branch | Located)[];
}

export interface Located {
  id: string;
  box: BoardBox;
  index: number;
  solid: boolean;
  branches: Branch[];
  visited: boolean;
}

const intersection = (items: Located[]): BoardBox | undefined => {
  if (!items.every(({ solid }) => solid)) return undefined;
  const x = Math.max(...items.map(({ box }) => box.x));
  const y = Math.max(...items.map(({ box }) => box.y));
  const w = Math.min(...items.map(({ box }) => box.x + box.w)) - x;
  const h = Math.min(...items.map(({ box }) => box.y + box.h)) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : undefined;
};

const divided = (items: Located[]): Branch => {
  const box = boxAround(items.map((item) => item.box));
  if (box === undefined) throw new Error("An index branch contains elements.");
  const branch: Branch = { box, common: intersection(items), remaining: items.length, children: items };
  for (const item of items) item.branches.push(branch);
  if (items.length > 12) {
    const axis = box.w > box.h ? "x" : "y";
    items.sort((a, b) => a.box[axis] - b.box[axis]);
    const mid = Math.floor(items.length / 2);
    branch.children = [divided(items.slice(0, mid)), divided(items.slice(mid))];
  }
  return branch;
};

const near = (a: BoardBox, b: BoardBox): boolean => {
  const x = Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w);
  const y = Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h);
  return Math.hypot(x, y) <= 2000;
};

export const exceedsFivePercent = ([a, b]: [BoardBox, BoardBox], size: number): boolean => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 && w * h * 20 > size;
};

interface Query {
  far: (item: Located) => boolean;
  pairs: (item: Located, visit: (other: Located) => void) => void;
}

interface Summary {
  full: () => boolean;
  count: (n: number) => void;
}

export const locations = (scene: BoardScene): Located[] => [...scene.boxes].toReversed().map(([id, box], index) => {
  const kind = scene.elements.get(id)?.kind;
  return { id, box, index, solid: kind !== "group" && kind !== "line", visited: false, branches: [] };
});

export const indexOfBoxes = (items: Located[], summary: Summary): Query => {
  const root = divided(items.slice());
  const far = (item: Located): boolean => {
    const hasOther = (node: Branch | Located): boolean => near(item.box, node.box) && ("id" in node ? node !== item : node.children.some(hasOther));
    return items.length > 1 && !hasOther(root);
  };
  const pairs = (item: Located, visit: (other: Located) => void): void => {
    item.visited = true;
    for (const branch of item.branches) branch.remaining -= 1;
    const walk = (node: Branch | Located): void => {
      if (!touches(item.box, node.box)) return;
      if ("id" in node) {
        if (!node.visited) visit(node);
      } else if (summary.full() && item.solid && node.common !== undefined && exceedsFivePercent([item.box, node.common], item.box.w * item.box.h)) {
        summary.count(node.remaining);
      } else node.children.forEach(walk);
    };
    walk(root);
  };
  return { far, pairs };
};
