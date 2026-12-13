import { type Board, type BoardElement, type BoardLine, scaled, type Scaling, type StoredProperties } from "@agentpages/board";
import { type Area, type GuideLine, type HandleName, type HandNow, Levels, movedBy, shifted, stretched } from "@agentpages/parts";
import type { Canvas } from "../canvas/canvas.js";
import type { Scene } from "../draw/scene.js";
import { type BeginGesture, NOTHING_DONE } from "../session/outcome.js";
import { areaOf, boxAroundAll, boxIn, drawnOf } from "../session/places.js";

/** What a person sees of a board while they move something. */
interface InSight {
  scale: number;
  /** The elements there. */
  ids: readonly string[];
}

/** What is seen on a canvas now. */
export const sightOf = ({ canvas, scene }: { canvas: Canvas; scene: Scene }): InSight => ({ scale: canvas.camera.scale, ids: scene.idsIn(canvas.seen) });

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
  const others = sight.ids.filter((id) => !ids.has(id) && board.elements.get(id)?.kind !== "line");
  return new Levels(drawnOf(board, others).flatMap((element) => boxAroundAll(board, [element]) ?? []).map(areaOf), sight.scale);
};

/** What a drag makes of the box around some elements, and the guides that this is on. */
type Dragged = (from: Area, drag: { now: HandNow; levels: Levels }) => { to: Area; guides: GuideLine[] };

const dragging = ({ ids, sight }: Held, dragged: Dragged): BeginGesture => (board) => {
  const elements = looseOf(board, ids);
  const from = boxAroundAll(board, elements);
  if (from === undefined) return from;
  const levels = levelsOf(board, { held: elements, sight });
  return (now) => {
    const { to, guides } = dragged(areaOf(from), { now, levels });
    return { ...NOTHING_DONE, sets: setsOf(elements, { from, to: boxIn(to) }), marks: { guides } };
  };
};

/** Moves elements to wherever they are dragged. */
export const moving = (held: Held): BeginGesture =>
  dragging(held, (from, drag) => {
    const { by, guides } = shifted(from, drag);
    return { to: movedBy(from, by), guides };
  });

/** Resizes elements by a handle of the box around them. */
export const stretching = (held: Held, handle: HandleName): BeginGesture => dragging(held, (from, drag) => stretched({ ...from, angle: 0 }, { handle, ...drag }));
