import type { BoardScene } from "../document/scene.js";
import type { BoardLine } from "../elements/types.js";

/** The lines that begin or end at one of some elements. */
export const linesAt = ({ elements }: BoardScene, ids: ReadonlySet<string>): BoardLine[] =>
  [...elements.values()].flatMap((line) => (line.kind === "line" && [line.from, line.to].some((end) => "element" in end && ids.has(end.element)) ? [line] : []));
