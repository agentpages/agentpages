import type { BoardPoint } from "@agentpages/protocol";
import type { BoardLine } from "../elements/types.js";
import { labelSize } from "./words.js";

/** How far two lines beside each other are apart at least, so that their heads are. */
const LEAST = 16;

/** What is left free beside the words of a line. */
const PADDING = 2;

/** The lines between the same two elements, either way, by their ids. One between others, or at a point, is in none. */
export const bundlesIn = (lines: readonly BoardLine[]): ((id: string) => readonly BoardLine[]) => {
  const bundles = new Map<string, BoardLine[]>();
  const bundleOf = new Map<string, BoardLine[]>();
  for (const line of lines.toSorted((one, other) => (one.id < other.id ? -1 : 1))) {
    if (!("element" in line.from) || !("element" in line.to)) continue;
    const pair = [line.from.element, line.to.element].toSorted().join("/");
    const bundle = bundles.get(pair) ?? [];
    bundles.set(pair, bundle);
    bundle.push(line);
    bundleOf.set(line.id, bundle);
  }
  return (id) => bundleOf.get(id) ?? [];
};

/** How far the words of a line reach to one side of it. */
const wordsBeside = ({ text }: BoardLine, across: BoardPoint): number => {
  if (text === "") return 0;
  const [w, h] = labelSize(text);
  return (w * Math.abs(across.x) + h * Math.abs(across.y)) / 2 + PADDING;
};

interface Beside {
  bundle: readonly BoardLine[];
  /** The direction in which they lie beside each other. Its length is 1. */
  across: BoardPoint;
  /** How far from the middle the first and the last may be. */
  room: number;
}

/** How far from the middle of its bundle a line is. */
export const asideOf = (id: string, { bundle, across, room }: Beside): number => {
  const places = new Map<string, number>();
  let [last, reach] = [0, 0];
  for (const line of bundle) {
    const beside = wordsBeside(line, across);
    if (places.size > 0) last += Math.max(LEAST, reach + beside);
    places.set(line.id, last);
    reach = beside;
  }
  const place = places.get(id);
  return place === undefined || last === 0 ? 0 : (place - last / 2) * Math.min(1, (2 * room) / last);
};
