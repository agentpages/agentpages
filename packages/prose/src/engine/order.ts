import * as Y from "yjs";

const namedBy = ({ origin, rightOrigin }: Y.Item): Y.ID[] => [origin, rightOrigin].filter((id) => id !== null);

/** The last ids that the maker of an item had of some clients: those it names, and those that they name. */
const knownBy = ({ store }: Y.Doc, item: Y.Item): Y.ID[] => {
  const named = namedBy(item);
  return [...named, ...named.flatMap((id) => namedBy(Y.getItem(store, id)))];
};

/** Whether the maker of an item had another one. What it wrote itself, as an undo does, is aside. */
const wasKnown = (doc: Y.Doc, item: Y.Item): ((other: Y.Item) => boolean) => {
  const known = knownBy(doc, item).filter(({ client }) => client !== item.id.client);
  return ({ id }) => known.some(({ client, clock }) => client === id.client && id.clock <= clock);
};

/** What is on either side of some items in a row that one client brought. */
interface Row {
  left: Y.Item | null;
  right: Y.Item | null;
}

/** The row of an item, and where in it the item is. */
interface Place {
  row: Row;
  at: number;
}

type Places = ReadonlyMap<Y.Item, Place>;

/** The rows of some items. A walk begins past the row of its item, so that what one person writes at once is not walked once for each item of it. */
const placesOf = (items: readonly Y.Item[]): Places => {
  const clients = new Map<Y.Item | null, number>(items.map((item) => [item, item.id.client]));
  const isOf = (item: Y.Item | null, client: number): item is Y.Item => clients.get(item) === client;
  const places = new Map<Y.Item, Place>();
  for (const first of items.filter(({ left, id }) => !isOf(left, id.client))) {
    const row: Row = { left: first.left, right: first };
    for (let at = 0; isOf(row.right, first.id.client); at += 1) {
      places.set(row.right, { row, at });
      row.right = row.right.right;
    }
  }
  return places;
};

type Side = "left" | "right";

/** Where a walk from an item goes: to one it names, or to the end, and no further than the row of one that it wrote itself. */
interface Goal {
  named: Y.Item | null;
  place: Place | undefined;
}

const isAt = (places: Places, [item, { named, place }]: [Y.Item, Goal]): boolean => item === named || (place !== undefined && places.get(item)?.row === place.row);

/** Whether a walk from past the row of an item comes where it goes, past nothing that the maker of the item had. */
const arrives = ([doc, places]: [Y.Doc, Places], { item, next: first, side, goal }: { item: Y.Item; next: Y.Item | null; side: Side; goal: Goal }): boolean => {
  const isKnown = wasKnown(doc, item);
  let next = first;
  while (next !== null && !isAt(places, [next, goal])) {
    if (isKnown(next)) return false;
    next = next[side];
  }
  return next !== null || goal.named === null;
};

const isBefore = (one: Place, other: Place): boolean => one.at < other.at;

/** Whether an item comes to the one it names on a side, or to the end when it names none, past nothing that its maker had. */
const reaches =
  ([doc, places]: [Y.Doc, Places], [item, own]: [Y.Item, Place]) =>
  (side: Side): boolean => {
    const id = side === "left" ? item.origin : item.rightOrigin;
    const named = id === null ? null : Y.getItem(doc.store, id);
    const place = named?.id.client === item.id.client ? places.get(named) : undefined;
    if (own.row === place?.row) return side === "left" ? isBefore(place, own) : isBefore(own, place);
    return arrives([doc, places], { item, next: own.row[side], side, goal: { named, place } });
  };

/**
 * Whether some items that a transaction brings do not all stand where Yjs puts them on every replica: after the one they
 * name on their left and before the one on their right, with nothing between that their maker had.
 */
export const isOutOfPlace = (doc: Y.Doc, items: readonly Y.Item[]): boolean => {
  const places = placesOf(items);
  return ![...places].every((placed) => (["left", "right"] as const).every(reaches([doc, places], placed)));
};
