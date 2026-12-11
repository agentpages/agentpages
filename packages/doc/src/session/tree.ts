import type { Block } from "../model/blocks.js";

/** Where a block is among others. */
export interface TreePlace {
  parent: string | null;
  index: string;
}

/** Whether a block is in another place than it was. A new block is. */
export const moved = (was: Block | undefined, now: Block): boolean =>
  was?.data.parent !== now.data.parent || was.data.index !== now.data.index;

type Places = Map<string | null, TreePlace>;

/** A block that looks for a place, `depth` at most the number of its ancestors there. */
interface Seeking {
  id: string;
  place: TreePlace;
  maxDepth: number;
}

const ancestorsIn = (places: Places, parent: string | null): (string | null)[] => {
  const ancestors: (string | null)[] = [];
  for (let up = parent; up !== null; up = places.get(up)?.parent ?? null) ancestors.push(up);
  return ancestors;
};

const fits = (places: Places, { id, place: { parent }, maxDepth }: Seeking): boolean => {
  const ancestors = ancestorsIn(places, parent);
  return places.has(parent) && ancestors.length <= maxDepth && !ancestors.includes(id);
};

/** The nearest place to the one a block seeks that it can have: there, or right after an ancestor of it. */
const nearest = ([places, known]: [Places, Places], { id, place, maxDepth }: Seeking): TreePlace => {
  const placeOf = (parent: string | null): TreePlace | undefined => places.get(parent) ?? known.get(parent);
  let found = place;
  for (let up = placeOf(found.parent); up !== undefined && !fits(places, { id, place: found, maxDepth }); up = placeOf(found.parent)) {
    found = { parent: up.parent, index: up.index + found.index };
  }
  return found;
};

interface Sides {
  was: ReadonlyMap<string, Block>;
  theirs: ReadonlyMap<string, Block>;
  mine: ReadonlyMap<string, Block>;
}

interface Growing {
  merged: ReadonlyMap<string, Block>;
  maxTreeDepth: number;
}

/**
 * Merged blocks as one tree. It starts as that of the other side, and then each block that I moved or made goes where
 * I put it. A block whose place is gone, too deep or under itself goes right after the nearest ancestor of that place.
 */
export const treeOf = ({ was, theirs, mine }: Sides, { merged, maxTreeDepth }: Growing): Block[] => {
  const places: Places = new Map();
  const known: Places = new Map([...was, ...theirs].map(([id, { data }]) => [id, data]));
  const put = (seeking: Seeking): void => {
    places.set(seeking.id, nearest([places, known], seeking));
  };
  [...theirs.values()].filter(({ id }) => merged.has(id)).forEach(({ id, data }) => {
    put({ id, place: data, maxDepth: Infinity });
  });
  [...mine.keys()].flatMap((id) => merged.get(id) ?? []).filter((block) => moved(theirs.get(block.id), block)).forEach(({ id, data }) => {
    put({ id, place: data, maxDepth: maxTreeDepth });
  });
  return [...merged.values()].map(({ id, data }) => {
    const { parent, index } = { ...data, ...places.get(id) };
    return { id, data: { ...data, parent, index } };
  });
};
