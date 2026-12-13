import type { Cancel, Present, Timers } from "@agentpages/protocol";
import type { Presences, Onlooker } from "../ports/presences.js";

/** How long a view is still there after its last request (PRESENCE-6). */
const LEAVING_MS = 5000;

interface Visit {
  /** How many times the view stays now. */
  stays: number;
  /** Keeps the view from leaving. */
  keep: Cancel;
  present?: Present;
  /** The number of the last change to what it shows. */
  changedAt: number;
}

interface Room {
  visits: Map<string, Visit>;
  /** The number of the last change that took a view away. */
  leftAt: number;
}

export interface PresencePorts {
  timers: Timers;
  /** Another id on every call, so that no host takes what it knew of another process for news of this one. */
  id: () => string;
}

const newRoom = (): Room => ({ visits: new Map(), leftAt: 0 });

const newVisit = (): Visit => ({ stays: 0, keep: () => {}, changedAt: 0 });

const isSame = (before: Present | undefined, now: Present): boolean => JSON.stringify(before) === JSON.stringify(now);

/** What `map` has under `key`, made when there is nothing. */
const foundIn = <T>(map: Map<string, T>, [key, make]: [string, () => T]): T => {
  const found = map.get(key) ?? make();
  map.set(key, found);
  return found;
};

type Changes = Pick<Presences, "watch"> & {
  /** The number of one more change. */
  next: () => number;
  /** Tells every other view of the page. */
  tell: (seat: Onlooker) => void;
};

const createChanges = (): Changes => {
  const state = { count: 0 };
  const watchers = new Set<{ seat: Onlooker; changed: () => void }>();
  return {
    next: () => {
      state.count += 1;
      return state.count;
    },
    tell: ({ pageId, key }) => {
      for (const { seat, changed } of watchers) if (seat.pageId === pageId && seat.key !== key) changed();
    },
    watch: (seat, changed) => {
      const watcher = { seat, changed };
      watchers.add(watcher);
      return () => {
        watchers.delete(watcher);
      };
    },
  };
};

const createRooms = (changes: Changes): { roomOf: (pageId: string) => Room; visitOf: (seat: Onlooker) => Visit; leave: (seat: Onlooker) => void } => {
  const rooms = new Map<string, Room>();
  const roomOf = (pageId: string): Room => foundIn(rooms, [pageId, newRoom]);
  return {
    roomOf: (pageId) => rooms.get(pageId) ?? newRoom(),
    visitOf: ({ pageId, key }) => foundIn(roomOf(pageId).visits, [key, newVisit]),
    leave: (seat) => {
      const room = roomOf(seat.pageId);
      const wasPresent = room.visits.get(seat.key)?.present !== undefined;
      room.visits.delete(seat.key);
      if (room.visits.size === 0) rooms.delete(seat.pageId);
      if (!wasPresent) return;
      room.leftAt = changes.next();
      changes.tell(seat);
    },
  };
};

/** The Presences of one process. */
export const createMemoryPresences = ({ timers, id }: PresencePorts): Presences => {
  const epoch = id();
  const changes = createChanges();
  const { roomOf, visitOf, leave } = createRooms(changes);
  return {
    watch: changes.watch,
    stay: (seat) => {
      const visit = visitOf(seat);
      visit.keep();
      visit.stays += 1;
      return () => {
        visit.stays -= 1;
        if (visit.stays === 0) visit.keep = timers.after(LEAVING_MS, () => { leave(seat); });
      };
    },
    set: (seat, shown) => {
      const visit = visitOf(seat);
      const present = { key: seat.key, ...shown };
      if (isSame(visit.present, present)) return;
      Object.assign(visit, { present, changedAt: changes.next() });
      changes.tell(seat);
    },
    read: ({ pageId, key }) => {
      const { visits, leftAt } = roomOf(pageId);
      const others = [...visits].filter(([other]) => other !== key).map(([, visit]) => visit);
      return {
        mark: `${epoch}.${Math.max(leftAt, ...others.map(({ changedAt }) => changedAt))}`,
        others: others.flatMap(({ present }) => present ?? []),
        isSet: visits.get(key)?.present !== undefined,
      };
    },
  };
};
