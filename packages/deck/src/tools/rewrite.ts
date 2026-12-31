import type { ThingOp, ThingTarget } from "@agentpages/things";
import type { Slide, SlideElement } from "../elements/elements.js";
import { differenceIn } from "./making.js";
import { refusedFor } from "./refused.js";
import { within } from "./snapshot.js";

/** An element, and what it stands in. */
interface Stood {
  element: SlideElement;
  parent: string | null;
}

const standingOf = (elements: readonly SlideElement[], parent: string | null = null): [string, Stood][] =>
  elements.flatMap((element) => [[element.id, { element, parent }] satisfies [string, Stood], ...standingOf(element.children, element.id)]);

/** Of two lists, whether what is in both is in the same order. */
const isInOrder = (was: readonly string[], now: readonly string[]): boolean => {
  const [left, right] = [was.filter((id) => now.includes(id)), now.filter((id) => was.includes(id))];
  return left.every((id, at) => id === right[at]);
};

const mustBeSameKind = (was: SlideElement, now: SlideElement): void => {
  if (was.kind !== now.kind) throw refusedFor("id_taken", `The id "${now.id}" is that of a ${was.kind}, and here it is on a ${now.kind}. An element keeps its kind: leave the id out to make another.`);
};

/** What some elements in one parent, or in none, take to stand there in place of what stood there. */
const standingOps = (before: ReadonlyMap<string, Stood>, { elements, parent }: { elements: readonly SlideElement[]; parent: string | null }): ThingOp[] => {
  const stood = [...before].filter(([, one]) => one.parent === parent).map(([id]) => id);
  const ids = elements.map(({ id }) => id);
  const stays = isInOrder(stood, ids) ? new Set(stood) : new Set<string>();
  return elements.flatMap((element, at): ThingOp[] => {
    const previous = ids[at - 1];
    const place: ThingTarget = previous === undefined ? { side: "start", ...(parent !== null && { in: parent }) } : { side: "after", of: previous };
    return [...elementOps(before, { element, place: stays.has(element.id) ? undefined : place }), ...standingOps(before, { elements: element.children, parent: element.id })];
  });
};

/** What one element takes to be what it is now, and where, when it does not stay where it was. */
const elementOps = (before: ReadonlyMap<string, Stood>, { element, place }: { element: SlideElement; place: ThingTarget | undefined }): ThingOp[] => {
  const was = before.get(element.id)?.element;
  const { id, kind } = element;
  if (was === undefined) return [{ op: "insert", root: "elements", things: [{ id, kind, set: differenceIn({ classes: [], style: {}, attributes: {} }, element) }], at: place ?? { side: "end" } }];
  mustBeSameKind(was, element);
  const set = differenceIn(was, element);
  return [
    ...(place === undefined ? [] : [{ op: "move", root: "elements", ids: [id], at: place } satisfies ThingOp]),
    ...(Object.keys(set).length === 0 ? [] : [{ op: "set", root: "elements", id, set } satisfies ThingOp]),
  ];
};

/** What makes one slide another. An element whose id and kind are still there is the same one, and only what differs is written. */
export const rewriteOps = (was: Slide, now: Slide): ThingOp[] => {
  const kept = new Set(within(now.elements).map(({ id }) => id));
  const gone = within(was.elements).map(({ id }) => id).filter((id) => !kept.has(id));
  const set = differenceIn(was, now);
  return [
    ...(Object.keys(set).length === 0 ? [] : [{ op: "set", root: "slide", set } satisfies ThingOp]),
    ...standingOps(new Map(standingOf(was.elements)), { elements: now.elements, parent: null }),
    ...(gone.length === 0 ? [] : [{ op: "delete", root: "elements", ids: gone, force: true } satisfies ThingOp]),
  ];
};
