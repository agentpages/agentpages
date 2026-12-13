import type { BoardBox, BoardFinding, BoardFindings } from "@agentpages/protocol";
import { ancestors, type BoardScene } from "../document/scene.js";
import type { BoardElement, BoardLine } from "../elements/types.js";
import { lineEnds } from "../geometry/ends.js";
import { boundTo, intersects } from "../geometry/intersection.js";
import { overflow } from "../geometry/words.js";

interface Located {
  element: BoardElement;
  box: BoardBox;
}

const whole = ({ x, y, w, h }: BoardBox): BoardBox => ({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });

const near = (a: BoardBox, b: BoardBox): boolean => {
  const x = Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w);
  const y = Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h);
  return Math.hypot(x, y) <= 2000;
};

const exceedsFivePercent = ([a, b]: [BoardBox, BoardBox], size: number): boolean => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w * h * 20 > size;
};

const crossing = (scene: BoardScene, [line, other]: [BoardLine, Located]): BoardFinding | undefined => {
  if (boundTo(line, other.element.id) || ["line", "group"].includes(other.element.kind)) return undefined;
  const ends = lineEnds(line, scene);
  return ends && intersects(ends, [other.box, false]) ? { finding: "line_crosses", line: line.id, element: other.element.id } : undefined;
};

const pair = (scene: BoardScene, [a, b]: [Located, Located]): BoardFinding | undefined => {
  if (a.element.kind === "line") return crossing(scene, [a.element, b]);
  if (b.element.kind === "line") return crossing(scene, [b.element, a]);
  if (!exceedsFivePercent([a.box, b.box], Math.min(a.box.w * a.box.h, b.box.w * b.box.h)) || ancestors(scene, b.element.id).includes(a.element.id)) return undefined;
  return { finding: "overlap", elements: [a.element.id, b.element.id], boxes: [whole(a.box), whole(b.box)] };
};

const affected = (scene: BoardScene, touched: Set<string>): Set<string> => {
  const ids = new Set(touched);
  for (const element of scene.elements.values()) {
    if (element.kind !== "line") continue;
    const { from, to } = element;
    if (("element" in from && touched.has(from.element)) || ("element" in to && touched.has(to.element))) ids.add(element.id);
  }
  return ids;
};

const locations = (scene: BoardScene): Located[] =>
  [...scene.elements.values()].flatMap((element) => {
    const box = scene.boxes.get(element.id);
    return box === undefined ? [] : [{ element, box }];
  });

const record = (result: BoardFindings, finding: BoardFinding | undefined): void => {
  if (finding === undefined) return;
  if (result.shown.length === 20) result.more += 1;
  else result.shown.push(finding);
};

const hasNear = (byX: readonly Located[], [item, at]: [Located, number]): boolean => {
  for (let d = 1; ; d += 1) {
    const [left, right] = [byX[at - d], byX[at + d]];
    if (left === undefined && right === undefined) return false;
    if ((left !== undefined && near(item.box, left.box)) || (right !== undefined && near(item.box, right.box))) return true;
  }
};

const checkItem = (byX: readonly Located[], [item, at, result]: [Located, number, BoardFindings]): void => {
  const { element } = item;
  const size = "text-size" in element ? overflow(element) : undefined;
  if (size !== undefined) record(result, { finding: "text_overflow", element: element.id, size });
  if (byX.length > 1 && !hasNear(byX, [item, at])) record(result, { finding: "far", element: element.id });
};

const checkPairs = (scene: BoardScene, [byX, ids, i, a, result]: [readonly Located[], ReadonlySet<string>, number, Located, BoardFindings]): void => {
  const aTouched = ids.has(a.element.id);
  const right = a.box.x + a.box.w;
  let j = i + 1;
  for (let b = byX[j]; b !== undefined && b.box.x < right; j += 1, b = byX[j]) {
    if (aTouched || ids.has(b.element.id)) record(result, pair(scene, [a, b]));
  }
};

export const findings = (scene: BoardScene, touched: Set<string>): BoardFindings => {
  const result: BoardFindings = { shown: [], more: 0 };
  const byX = locations(scene).toSorted((one, other) => one.box.x - other.box.x);
  const ids = affected(scene, touched);
  for (const [i, a] of byX.entries()) {
    if (ids.has(a.element.id)) checkItem(byX, [a, i, result]);
    checkPairs(scene, [byX, ids, i, a, result]);
  }
  return result;
};
