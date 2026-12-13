import { type Board, type BoardElement, type BoardLine, type BoardText, boxOf, renamedThings, scaled, type Scaling, type StoredProperties } from "@agentpages/board";
import { type Area, type GuideLine, type HandleName, type HandNow, Levels, movedBy, shifted, stretched } from "@agentpages/parts";
import type { Canvas } from "../canvas/canvas.js";
import type { Scene } from "../draw/scene.js";
import { type BeginGesture, type GestureOutcome, NOTHING_DONE } from "../session/outcome.js";
import { areaOf, boxAroundAll, boxIn, drawnOf, isOneText } from "../session/places.js";
import { shiftedThings, thingsOf } from "../steps/copies.js";

/** What a person sees of a board while they move something. */
interface InSight {
  scale: number;
  /** The elements there. */
  ids: readonly string[];
}

/** What is seen on a canvas now. */
export const sightOf = ({ canvas, scene }: { canvas: Canvas; scene: Scene }): InSight => ({ scale: canvas.camera.scale, ids: scene.idsIn(canvas.seen) });

/** How high a text is with its words broken at its width. */
export type HeightOf = (text: BoardText) => number;

interface Held {
  ids: readonly string[];
  sight: InSight;
}

const isBound = ({ from, to }: BoardLine): boolean => "element" in from && "element" in to;

/** What is written of some elements. A line between two others goes where those go. */
const looseOf = (board: Board, ids: readonly string[]): BoardElement[] => drawnOf(board, ids).filter((element) => element.kind !== "line" || !isBound(element));

const isSame = (one: unknown, other: unknown): boolean => JSON.stringify(one) === JSON.stringify(other);

/** What a scaling writes of an element that is not so already. */
const writtenOf = (element: BoardElement, scaling: Scaling): StoredProperties => {
  const now = new Map<string, unknown>(Object.entries(element));
  return Object.fromEntries(Object.entries(scaled(element, scaling)).filter(([name, value]) => !isSame(now.get(name), value)));
};

const setsOf = (elements: readonly BoardElement[], scaling: Scaling): Map<string, StoredProperties> =>
  new Map(elements.map((element): [string, StoredProperties] => [element.id, writtenOf(element, scaling)]).filter(([, set]) => Object.keys(set).length > 0));

/** The elements that are in sight and stay where they are, by which what is moved can stand. */
const levelsOf = (board: Board, { held, sight }: { held: readonly BoardElement[]; sight: InSight }): Levels => {
  const ids = new Set(held.map(({ id }) => id));
  const areas: Area[] = [];
  for (const id of sight.ids) {
    const element = ids.has(id) ? undefined : board.elements.get(id);
    const box = element === undefined || element.kind === "line" ? undefined : boxOf(element, board);
    if (box !== undefined) areas.push(areaOf(box));
  }
  return new Levels(areas, sight.scale);
};

/** What a drag makes of the box around some elements, and the guides that this is on. */
type Dragged = (from: Area, drag: { now: HandNow; levels: Levels }) => { to: Area; guides: GuideLine[] };

interface Dragging {
  dragged: Dragged;
  /** What is written of the elements. Without it they go where they are dragged. */
  written?: (elements: readonly BoardElement[], scaling: Scaling) => Pick<GestureOutcome, "adds" | "sets">;
}

const writtenOfAll: NonNullable<Dragging["written"]> = (elements, scaling) => ({ ...NOTHING_DONE, sets: setsOf(elements, scaling) });

const dragging = ({ ids, sight }: Held, { dragged, written = writtenOfAll }: Dragging): BeginGesture => (board) => {
  const elements = looseOf(board, ids);
  const from = boxAroundAll(board, elements);
  if (from === undefined) return from;
  const levels = levelsOf(board, { held: elements, sight });
  return (now) => {
    const { to, guides } = dragged(areaOf(from), { now, levels });
    return { ...written(elements, { from, to: boxIn(to) }), marks: { guides }, isPlaced: true };
  };
};

const byHand: Dragged = (from, drag) => {
  const { by, guides } = shifted(from, drag);
  return { to: movedBy(from, by), guides };
};

/** Moves elements to wherever they are dragged. */
export const moving = (held: Held): BeginGesture => dragging(held, { dragged: byHand });

/** Puts copies of elements wherever they are dragged, in the group that those are in. The elements stay. */
export const copying = (held: Held, { into, newId }: { into: string | null; newId: () => string }): BeginGesture => {
  const names = new Map<string, string>();
  const nameOf = (id: string): string => {
    const name = names.get(id) ?? newId();
    names.set(id, name);
    return name;
  };
  return (board) => {
    const copies = renamedThings(thingsOf(board, held.ids), nameOf);
    return dragging(held, {
      dragged: (from, { now, levels }) => byHand(from, { now: { ...now, alt: false }, levels }),
      written: (_, { from, to }) => ({ ...NOTHING_DONE, adds: { things: shiftedThings(copies, { x: to.x - from.x, y: to.y - from.y }), into } }),
    })(board);
  };
};

/** What the width of a text makes of its height, which it has from its words alone. */
const withHeights = (elements: readonly BoardElement[], { sets, heightOf }: { sets: Map<string, StoredProperties>; heightOf: HeightOf }): Map<string, StoredProperties> => {
  for (const element of elements) {
    const size = sets.get(element.id)?.size;
    if (element.kind !== "text" || size === undefined) continue;
    const [width] = size;
    sets.set(element.id, { ...sets.get(element.id), size: [width, heightOf({ ...element, size })] });
  }
  return sets;
};

/** What a handle is told of the hand: a picture keeps its ratio, and a text alone is only widened. */
const handFor = (elements: readonly BoardElement[], now: HandNow): HandNow => {
  if (isOneText(elements)) return { ...now, by: { x: now.by.x, y: 0 }, shift: false };
  return { ...now, shift: now.shift || elements.some(({ kind }) => kind === "picture") };
};

/** Resizes elements by a handle of the box around them. */
export const stretching = (held: Held, { handle, heightOf }: { handle: HandleName; heightOf: HeightOf }): BeginGesture => (board) => {
  const elements = looseOf(board, held.ids);
  return dragging(held, {
    dragged: (from, { now, levels }) => stretched({ ...from, angle: 0 }, { handle, now: handFor(elements, now), levels }),
    written: (_, scaling) => ({ ...NOTHING_DONE, sets: withHeights(elements, { sets: setsOf(elements, scaling), heightOf }) }),
  })(board);
};
