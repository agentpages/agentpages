import type { BoardLine } from "@agentpages/board";
import { make, makeSvg } from "@agentpages/parts";
import type { BoardBox, BoardPoint } from "@agentpages/protocol";
import { drawing, said } from "./drawing.js";
import { STROKES } from "./units.js";

/** A line as it is drawn: its ends, and the way from the first to the second, 1 long. */
interface Course {
  from: BoardPoint;
  to: BoardPoint;
  length: number;
  way: BoardPoint;
}

const courseOf = ([from, to]: readonly [BoardPoint, BoardPoint]): Course => {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const length = Math.hypot(dx, dy);
  return { from, to, length, way: { x: dx / length, y: dy / length } };
};

/** The point so far from another on the way. */
const along = ({ x, y }: BoardPoint, { way, by }: { way: BoardPoint; by: number }): BoardPoint => ({ x: x + way.x * by, y: y + way.y * by });

/** A head with its tip at a point, that a way leads to. */
const headAt = (tip: BoardPoint, { way, size }: { way: BoardPoint; size: number }): string => {
  const [base, aside] = [along(tip, { way, by: -size }), { x: -way.y, y: way.x }];
  const side = (by: number): string => said(along(base, { way: aside, by: by * size }));
  return `M${said(tip)}L${side(0.42)}L${side(-0.42)}Z`;
};

/** The path of a line, which stops inside its heads, and that of each head. A short line has small ones. */
const pathsOf = ({ from, to, length, way }: Course, { head, width }: { head: BoardLine["head"]; width: number }): { line: string; heads: string[] } => {
  const size = Math.min(6 + 3.5 * width, length / 2);
  const [atEnd, atStart] = [head !== "none", head === "both"];
  const [start, end] = [along(from, { way, by: atStart ? size * 0.8 : 0 }), along(to, { way, by: atEnd ? -size * 0.8 : 0 })];
  return {
    line: `M${said(start)}L${said(end)}`,
    heads: [...(atEnd ? [headAt(to, { way, size })] : []), ...(atStart ? [headAt(from, { way: { x: -way.x, y: -way.y }, size })] : [])],
  };
};

/** Where the words of a line are: their middle is there. */
export const middleOfLine = ([from, to]: readonly [BoardPoint, BoardPoint]): BoardPoint => ({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });

const labelOf = ({ text }: BoardLine, { from, to }: Course): HTMLElement[] => {
  if (text === "") return [];
  const { x, y } = middleOfLine([from, to]);
  const middle = make("div", { attributes: { class: "middle" }, children: [make("p", { children: [text] })] });
  middle.style.margin = `${String(y)}px 0 0 ${String(x)}px`;
  return [middle];
};

const relative = ({ x, y }: BoardPoint, corner: BoardPoint): BoardPoint => ({ x: x - corner.x, y: y - corner.y });

/** The bounding box of a line's two ends. */
export const lineBox = ([from, to]: readonly [BoardPoint, BoardPoint]): BoardBox => ({
  x: Math.min(from.x, to.x),
  y: Math.min(from.y, to.y),
  w: Math.abs(to.x - from.x),
  h: Math.abs(to.y - from.y),
});

/** What a line is drawn of, in the units of the board from a corner of it. One without room between its ends is nothing. */
export const lineParts = (line: BoardLine, { corner, ends: [from, to] }: { corner: BoardPoint; ends: readonly [BoardPoint, BoardPoint] }): Element[] => {
  const course = courseOf([relative(from, corner), relative(to, corner)]);
  if (course.length === 0) return [];
  const paths = pathsOf(course, { head: line.head, width: STROKES[line["stroke-width"]] });
  const strokes = ["reach", "stroke"].map((name) => makeSvg("path", { attributes: { class: name, d: paths.line } }));
  return [drawing([...strokes, ...paths.heads.map((d) => makeSvg("path", { attributes: { class: "head", d } }))]), ...labelOf(line, course)];
};
