import * as Y from "yjs";

const itemAt = (doc: Y.Doc, id: Y.ID | null): Y.Item | null => {
  const found = id === null ? null : Y.getItem(doc.store, id);
  return found instanceof Y.Item ? found : null;
};

const idsIn = (ids: readonly (Y.ID | null)[]): Y.ID[] => ids.filter((id) => id !== null);

/** The last ids that the maker of an item had of some clients: those it names, and those that they name. */
const knownBy = (doc: Y.Doc, { origin, rightOrigin }: Y.Item): Y.ID[] => {
  const named = idsIn([origin, rightOrigin]);
  return [...named, ...named.flatMap((id) => itemAt(doc, id) ?? []).flatMap((item) => idsIn([item.origin, item.rightOrigin]))];
};

/** Whether the maker of an item had another one. What it wrote itself, as an undo does, is aside. */
const wasKnown = (doc: Y.Doc, item: Y.Item): ((other: Y.Item) => boolean) => {
  const known = knownBy(doc, item).filter(({ client }) => client !== item.id.client);
  return ({ id }) => known.some(({ client, clock }) => client === id.client && id.clock <= clock);
};

/** Items in a row that one client brought, and where in the row an item is. */
interface Place {
  row: Y.Item[];
  at: number;
}

type Places = ReadonlyMap<Y.Item | null, Place>;

const rowFrom = (first: Y.Item, isIn: (item: Y.Item) => boolean): Y.Item[] => {
  const row: Y.Item[] = [];
  for (let item: Y.Item | null = first; item !== null && isIn(item); item = item.right) row.push(item);
  return row;
};

/** The rows of some items. A walk passes a row in one step, so that what one person writes at once is not walked once for each item of it. */
const placesOf = (items: readonly Y.Item[]): Places => {
  const brought = new Set<Y.Item | null>(items);
  const isWith = (client: number) => (item: Y.Item | null): boolean => brought.has(item) && item?.id.client === client;
  const firsts = items.filter(({ left, id }) => !isWith(id.client)(left));
  return new Map(firsts.map((first) => rowFrom(first, isWith(first.id.client))).flatMap((row) => row.map((item, at): [Y.Item, Place] => [item, { row, at }])));
};

type Side = "left" | "right";

/** What is after the row of an item on a side, or after the item alone when it is in none. */
const past = (places: Places, [item, side]: [Y.Item, Side]): Y.Item | null => {
  const row = places.get(item)?.row ?? [item];
  return row.at(side === "left" ? 0 : -1)?.[side] ?? null;
};

/** Where a walk from an item goes: to one it names, or to the end, and no further than the row of one that it wrote itself. */
interface Goal {
  named: Y.Item | null;
  place: Place | undefined;
}

const isAt = (places: Places, [item, { named, place }]: [Y.Item | null, Goal]): boolean =>
  item === named || item === null || (place !== undefined && places.get(item)?.row === place.row);

/** Whether a walk from an item comes where it goes, past nothing that the maker of the item had. */
const arrives = ([doc, places]: [Y.Doc, Places], { item, side, goal }: { item: Y.Item; side: Side; goal: Goal }): boolean => {
  const isKnown = wasKnown(doc, item);
  let next = past(places, [item, side]);
  while (next !== null && !isAt(places, [next, goal])) {
    if (isKnown(next)) return false;
    next = next.id.client === item.id.client ? past(places, [next, side]) : next[side];
  }
  return next !== null || goal.named === null;
};

const isBefore = (one: Place, other: Place): boolean => one.at < other.at;

/** Whether an item comes to the one it names on a side, or to the end when it names none, past nothing that its maker had. */
const reaches =
  ([doc, places]: [Y.Doc, Places], item: Y.Item) =>
  (side: Side): boolean => {
    const named = itemAt(doc, side === "left" ? item.origin : item.rightOrigin);
    const [own, place] = [places.get(item), named?.id.client === item.id.client ? places.get(named) : undefined];
    if (own !== undefined && own.row === place?.row) return side === "left" ? isBefore(place, own) : isBefore(own, place);
    return arrives([doc, places], { item, side, goal: { named, place } });
  };

/**
 * Whether some items that a transaction brings do not all stand where Yjs puts them on every replica: after the one they
 * name on their left and before the one on their right, with nothing between that their maker had.
 */
export const isOutOfPlace = (doc: Y.Doc, items: readonly Y.Item[]): boolean => {
  const listed = items.filter(({ parentSub }) => parentSub === null);
  const places = placesOf(listed);
  return !listed.every((item) => (["left", "right"] as const).every(reaches([doc, places], item)));
};
