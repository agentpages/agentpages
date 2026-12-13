import { ELEMENTS, type ThingOp, UNWRITTEN } from "@agentpages/board";
import { type Area, aroundPoints, type Point } from "@agentpages/parts";
import { type BeginGesture, NOTHING_DONE } from "../session/outcome.js";
import type { BoxTool } from "./tools.js";

type Pair = [number, number];

/** What a tool makes, and how large it is when a person only clicks. */
const MADE: Readonly<Record<BoxTool, { kind: "sticky" | "text" | "shape"; set: Record<string, unknown> }>> = {
  sticky: { kind: "sticky", set: {} },
  text: { kind: "text", set: {} },
  rect: { kind: "shape", set: { shape: "rect" } },
  ellipse: { kind: "shape", set: { shape: "ellipse" } },
  diamond: { kind: "shape", set: { shape: "diamond" } },
};

const inserting = (tool: BoxTool, place: { at: Pair; size?: Pair }): ThingOp => {
  const { kind, set } = MADE[tool];
  return { op: "insert", root: ELEMENTS, things: [{ kind, set: { ...set, ...place } }], at: { side: "end" } };
};

/** Makes an element about a point, or words that begin there. */
export const madeAt = (tool: BoxTool, { x, y }: Point): ThingOp => {
  const [width, height] = UNWRITTEN[MADE[tool].kind].size;
  return inserting(tool, { at: [Math.round(tool === "text" ? x : x - width / 2), Math.round(y - height / 2)] });
};

const whole = ({ left, top, width, height }: Area): { at: Pair; size: Pair } => ({ at: [Math.round(left), Math.round(top)], size: [Math.max(1, Math.round(width)), Math.max(1, Math.round(height))] });

/** The point that makes a box from another one as high as it is wide. */
const squared = (from: Point, { x, y }: Point): Point => {
  const side = Math.max(Math.abs(x - from.x), Math.abs(y - from.y));
  return { x: from.x + Math.sign(x - from.x) * side, y: from.y + Math.sign(y - from.y) * side };
};

/** Makes an element in the box that is dragged. With Shift it is as high as it is wide. */
export const making = (tool: BoxTool, from: Point): BeginGesture => () => ({ at, shift }) => {
  const area = aroundPoints([from, shift ? squared(from, at) : at]);
  return { ...NOTHING_DONE, ops: [inserting(tool, whole(area))], marks: { marquee: [area] } };
};
