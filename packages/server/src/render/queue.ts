import { type Outcome, refuse } from "../pipeline/index.js";

/** How many take a turn: one runs and the others wait. */
const PLACES = 5;

/** The last places, which no download takes. */
const KEPT_FROM_DOWNLOADS = 2;

/** About how long a file takes: in six attempts a view waits out the slowest print. */
const RETRY_AFTER_MS = 3000;

/** What runs when its turn comes. */
type Turn<T> = () => Promise<Outcome<T>>;

/** The one queue of what takes long, in which one runs at a time. Whatever finds no place is refused. */
export interface Queue {
  /** Takes a turn for the owner or an agent. */
  take: <T>(turn: Turn<T>) => Promise<Outcome<T>>;
  /** Takes a turn for a reader. A page has one download at a time in the queue. */
  download: <T>(pageId: string, turn: Turn<T>) => Promise<Outcome<T>>;
}

const full = (why: string): Promise<Outcome<never>> => Promise.resolve(refuse({ error: "RateLimited", message: `${why} Wait ${RETRY_AFTER_MS} ms, then repeat the same call.`, retryAfterMs: RETRY_AFTER_MS }));

export const queueOf = (): Queue => {
  const downloading = new Set<string>();
  const state: { taken: number; last: Promise<unknown> } = { taken: 0, last: Promise.resolve() };
  const leave = (): void => {
    state.taken -= 1;
  };
  const enter = <T>(turn: Turn<T>): Promise<Outcome<T>> => {
    state.taken += 1;
    const mine = state.last.then(turn);
    state.last = mine.then(leave, leave);
    return mine;
  };
  return {
    take: (turn) => (state.taken < PLACES ? enter(turn) : full("Too many pictures and files are being made now.")),
    download: (pageId, turn) => {
      if (downloading.has(pageId)) return full("Another download of this page is being made now.");
      if (state.taken >= PLACES - KEPT_FROM_DOWNLOADS) return full("Too many files are being made now.");
      downloading.add(pageId);
      return enter(turn).finally(() => {
        downloading.delete(pageId);
      });
    },
  };
};

/** A turn that makes something of what is found anew when it comes. */
export const anew =
  <Found, T>(again: () => Promise<Outcome<Found>>, make: (found: Found) => Promise<Outcome<T>>): Turn<T> =>
  async () => {
    const found = await again();
    return found.ok ? make(found.value) : found;
  };
