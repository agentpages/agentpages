import type { BoardBox, BoardFinding, BoardFindings } from "@agentpages/protocol";
import { ancestors, type BoardScene } from "../document/scene.js";
import type { BoardLine } from "../elements/types.js";
import { lineEnds } from "../geometry/ends.js";
import { boundTo, intersects } from "../geometry/intersection.js";
import { overflow } from "../geometry/words.js";
import { exceedsFivePercent, indexOfBoxes, locations, type Located } from "./index.js";

const whole = ({ x, y, w, h }: BoardBox): BoardBox => ({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });

const crossing = (scene: BoardScene, [line, other]: [BoardLine, Located]): BoardFinding | undefined => {
  if (boundTo(line, other.id) || ["line", "group"].includes(String(scene.elements.get(other.id)?.kind))) return undefined;
  const ends = lineEnds(line, (id) => scene.elements.get(id));
  return ends && intersects(ends, [other.box, false]) ? { finding: "line_crosses", line: line.id, element: other.id } : undefined;
};

const pair = (scene: BoardScene, [a, b]: [Located, Located]): BoardFinding | undefined => {
  const one = scene.elements.get(a.id);
  const two = scene.elements.get(b.id);
  if (one?.kind === "line") return crossing(scene, [one, b]);
  if (two?.kind === "line") return crossing(scene, [two, a]);
  if (!exceedsFivePercent([a.box, b.box], Math.min(a.box.w * a.box.h, b.box.w * b.box.h)) || ancestors(scene, b.id).includes(a.id)) return undefined;
  return { finding: "overlap", elements: [a.id, b.id], boxes: [whole(a.box), whole(b.box)] };
};

const textSize = (scene: BoardScene, id: string): [number, number] | undefined => {
  const element = scene.elements.get(id);
  return element !== undefined && "text-size" in element ? overflow(element.text, element.size) : undefined;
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

export const findings = (scene: BoardScene, touched: Set<string>): BoardFindings => {
  const result: BoardFindings = { shown: [], more: 0 };
  const full = (): boolean => result.shown.length === 20;
  const add = (finding: BoardFinding | undefined): void => {
    if (finding === undefined) return;
    if (full()) result.more += 1;
    else result.shown.push(finding);
  };
  const items = locations(scene);
  const ids = affected(scene, touched);
  if (items.length === 0) return result;
  const search = indexOfBoxes(items, { full, count: (n) => { result.more += n; } });
  for (const item of items) {
    const { id } = item;
    if (!ids.has(id)) continue;
    const size = textSize(scene, id);
    if (size !== undefined) add({ finding: "text_overflow", element: id, size });
    if (search.far(item)) add({ finding: "far", element: id });
    search.pairs(item, (other) => { add(pair(scene, item.index < other.index ? [item, other] : [other, item])); });
  }
  return result;
};
