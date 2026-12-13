import * as Y from "yjs";

const namedBy = ({ origin, rightOrigin }: Y.Item): Y.ID[] => [origin, rightOrigin].filter((id) => id !== null);

/** The last ids that the maker of an item had of other clients: those it names, and those that they name. What it wrote itself, as an undo does, is aside. */
const knownBy = ({ store }: Y.Doc, item: Y.Item): Y.ID[] => {
  const named = namedBy(item);
  return [...named, ...named.flatMap((id) => namedBy(Y.getItem(store, id)))].filter(({ client }) => client !== item.id.client);
};

type Side = "left" | "right";

/** What is on either side of some items in a row that one client brought. */
interface Row {
  left: Y.Item | null;
  right: Y.Item | null;
  /** The first clock of each client from there to the end of the text, once it was asked for. */
  firsts: Partial<Record<Side, ReadonlyMap<number, number>>>;
}

const isBeforeFirst = ({ client, clock }: Y.ID, firsts: ReadonlyMap<number, number>): boolean => clock < (firsts.get(client) ?? Infinity);

const firstsFrom = (item: Y.Item | null, side: Side): ReadonlyMap<number, number> => {
  const firsts = new Map<number, number>();
  for (let next = item; next !== null; next = next[side]) {
    if (isBeforeFirst(next.id, firsts)) firsts.set(next.id.client, next.id.clock);
  }
  return firsts;
};

/** The first clocks on a side of a row, for which the text is walked once, however many items of the row name no neighbour there. */
const firstsOn = (row: Row, side: Side): ReadonlyMap<number, number> => (row.firsts[side] ??= firstsFrom(row[side], side));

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
    const row: Row = { left: first.left, right: first, firsts: {} };
    for (let at = 0; isOf(row.right, first.id.client); at += 1) {
      places.set(row.right, { row, at });
      row.right = row.right.right;
    }
  }
  return places;
};

/** Where a walk from an item goes: to one it names, and no further than the row of one that it wrote itself. */
interface Goal {
  named: Y.Item;
  place: Place | undefined;
}

const isAt = (places: Places, [item, { named, place }]: [Y.Item, Goal]): boolean => item === named || (place !== undefined && places.get(item)?.row === place.row);

/** Whether a walk from past the row of an item comes where it goes, past nothing that the maker of the item had. */
const arrives = ([doc, places]: [Y.Doc, Places], { item, next: first, side, goal }: { item: Y.Item; next: Y.Item | null; side: Side; goal: Goal }): boolean => {
  const known = knownBy(doc, item);
  let next = first;
  while (next !== null && !isAt(places, [next, goal])) {
    const { id } = next;
    if (known.some(({ client, clock }) => client === id.client && id.clock <= clock)) return false;
    next = next[side];
  }
  return next !== null;
};

const isBefore = (one: Place, other: Place): boolean => Math.min(one.at, other.at) === one.at;

/** Whether an item, which Yjs puts after the one it names on its left, comes to the one it names on a side, or to the end when it names none, past nothing that its maker had. */
const reaches =
  ([doc, places]: [Y.Doc, Places], [item, own]: [Y.Item, Place]) =>
  (side: Side): boolean => {
    const id = side === "left" ? item.origin : item.rightOrigin;
    if (id === null) {
      const firsts = firstsOn(own.row, side);
      return knownBy(doc, item).every((known) => isBeforeFirst(known, firsts));
    }
    const named = Y.getItem(doc.store, id);
    const place = named.id.client === item.id.client ? places.get(named) : undefined;
    if (own.row === place?.row) return side === "left" || isBefore(own, place);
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
