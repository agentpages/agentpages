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
  return w > 0 && h > 0 && w * h * 20 > size;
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

const checkItem = (scene: BoardScene, [item, items, result]: [Located, readonly Located[], BoardFindings]): void => {
  const { element, box } = item;
  const size = "text-size" in element ? overflow(element) : undefined;
  if (size !== undefined) record(result, { finding: "text_overflow", element: element.id, size });
  if (items.length > 1 && !items.some((other) => other !== item && near(box, other.box))) record(result, { finding: "far", element: element.id });
};

export const findings = (scene: BoardScene, touched: Set<string>): BoardFindings => {
  const result: BoardFindings = { shown: [], more: 0 };
  const items = locations(scene);
  const ids = affected(scene, touched);
  for (const [i, a] of items.entries()) {
    const aTouched = ids.has(a.element.id);
    if (aTouched) checkItem(scene, [a, items, result]);
    const rest = items.slice(i + 1);
    const others = aTouched ? rest : rest.filter((b) => ids.has(b.element.id));
    for (const b of others) record(result, pair(scene, [a, b]));
  }
  return result;
};
