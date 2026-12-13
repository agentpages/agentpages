import type { Present, Timers } from "@agentpages/protocol";
import type { Attendee, Onlooker, Presences } from "../ports/presences.js";

interface Visit {
  /** How many times the view stays now, with those that linger. */
  stays: number;
  present?: Present;
  person?: string;
  /** The number of the last change to what it shows. */
  changedAt: number;
}

interface Room {
  visits: Map<string, Visit>;
  watchers: Set<() => void>;
  /** The number of the last change that took a view away. */
  leftAt: number;
}

export interface PresencePorts {
  timers: Timers;
  /** Another id on every call, so that no host takes what it knew of another process for news of this one. */
  id: () => string;
}

const newRoom = (): Room => ({ visits: new Map(), watchers: new Set(), leftAt: 0 });

const newVisit = (): Visit => ({ stays: 0, changedAt: 0 });

const isSame = (before: Present | undefined, now: Present): boolean => JSON.stringify(before) === JSON.stringify(now);

const tell = ({ watchers }: Room): void => {
  for (const changed of watchers) changed();
};

interface Rooms {
  /** The room of a page, for as long as somebody is in it or watches it. */
  enter: (pageId: string) => Room;
  /** Forgets the room when nobody is in it and nobody watches it. */
  close: (pageId: string, room: Room) => void;
  /** A room to read, which is empty when there is none. */
  look: (pageId: string) => Room;
}

const createRooms = (): Rooms => {
  const rooms = new Map<string, Room>();
  return {
    enter: (pageId) => {
      const room = rooms.get(pageId) ?? newRoom();
      rooms.set(pageId, room);
      return room;
    },
    close: (pageId, room) => {
      if (room.visits.size === 0 && room.watchers.size === 0) rooms.delete(pageId);
    },
    look: (pageId) => rooms.get(pageId) ?? newRoom(),
  };
};

interface Guests extends Pick<Presences, "set" | "unset"> {
  arrive: (seat: Onlooker) => Visit;
  leave: (seat: Onlooker) => void;
}

/** Another number on every call, from 1. */
const changeNumbers = (): (() => number) => {
  const changes = { count: 0 };
  return () => {
    changes.count += 1;
    return changes.count;
  };
};

const createGuests = ({ enter, close }: Rooms): Guests => {
  const next = changeNumbers();
  const arrive = ({ pageId, key }: Onlooker): Visit => {
    const room = enter(pageId);
    const there = room.visits.get(key);
    if (there !== undefined) return there;
    const visit = newVisit();
    room.visits.set(key, visit);
    tell(room);
    return visit;
  };
  const unset = (seat: Onlooker): void => {
    const visit = arrive(seat);
    if (visit.present === undefined) return;
    const room = enter(seat.pageId);
    delete visit.present;
    room.leftAt = next();
    tell(room);
  };
  return {
    arrive,
    unset,
    set: (seat, { name, data, ...who }) => {
      const visit = arrive(seat);
      const present = { key: seat.key, name, data };
      if (isSame(visit.present, present)) return;
      Object.assign(visit, { present, ...who, changedAt: next() });
      tell(enter(seat.pageId));
    },
    leave: (seat) => {
      unset(seat);
      const room = enter(seat.pageId);
      room.visits.delete(seat.key);
      close(seat.pageId, room);
    },
  };
};

const attendee = ([key, { present, person }]: [string, Visit]): Attendee => Object.assign({ key, isSet: present !== undefined }, person === undefined ? {} : { person });

/** The Presences of one process. */
export const createMemoryPresences = ({ timers, id }: PresencePorts): Presences => {
  const epoch = id();
  const rooms = createRooms();
  const { arrive, leave, set, unset } = createGuests(rooms);
  return {
    set,
    unset,
    stay: (seat) => {
      const visit = arrive(seat);
      visit.stays += 1;
      const end = (): void => {
        visit.stays -= 1;
        if (visit.stays === 0) leave(seat);
      };
      return (lingerMs) => void timers.after(lingerMs, end);
    },
    watch: (pageId, changed) => {
      const room = rooms.enter(pageId);
      room.watchers.add(changed);
      return () => {
        room.watchers.delete(changed);
        rooms.close(pageId, room);
      };
    },
    attending: (pageId) =>
      [...rooms.look(pageId).visits].map(attendee),
    read: ({ pageId, key }) => {
      const { visits, leftAt } = rooms.look(pageId);
      const others = [...visits].filter(([other]) => other !== key).map(([, visit]) => visit);
      return {
        mark: `${epoch}.${others.reduce((latest, { changedAt }) => Math.max(latest, changedAt), leftAt)}`,
        others: others.flatMap(({ present }) => present ?? []),
        isSet: visits.get(key)?.present !== undefined,
        isAlone: others.length === 0,
      };
    },
  };
};
