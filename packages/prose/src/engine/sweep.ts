/** Some letters of one client that a block holds as copies, and the rank of that block. */
export interface Run<T> {
  from: number;
  to: number;
  rank: number;
  owner: T;
}

/** Where a run holds letters that a run of a higher rank holds too. */
export interface Covered<T> {
  run: Run<T>;
  from: number;
  to: number;
}

interface Event<T> {
  at: number;
  run: Run<T>;
  starts: boolean;
}

interface Live<T> {
  run: Run<T>;
  order: number;
  /** Where the run began to be covered, while it is. */
  since: number | null;
}

/** A heap of the runs that hold the letter the sweep is at, the highest rank on top. */
class Ranks<T> {
  readonly #all: Live<T>[] = [];

  readonly #gone = new Set<Live<T>>();

  #above(one: Live<T>, other: Live<T>): boolean {
    return one.run.rank === other.run.rank ? one.order < other.order : one.run.rank > other.run.rank;
  }

  #swap(one: number, other: number): void {
    const held = this.#all[one];
    const swapped = this.#all[other];
    if (held === undefined || swapped === undefined) return;
    this.#all[one] = swapped;
    this.#all[other] = held;
  }

  #higher(at: number, child: number): number {
    const [parent, below] = [this.#all[at], this.#all[child]];
    return parent !== undefined && below !== undefined && this.#above(below, parent) ? child : at;
  }

  #sink(at: number): void {
    const top = this.#higher(this.#higher(at, at * 2 + 1), at * 2 + 2);
    if (top === at) return;
    this.#swap(at, top);
    this.#sink(top);
  }

  #rise(at: number): void {
    const parent = Math.floor((at - 1) / 2);
    if (at === 0 || this.#higher(parent, at) === parent) return;
    this.#swap(at, parent);
    this.#rise(parent);
  }

  add(live: Live<T>): void {
    this.#all.push(live);
    this.#rise(this.#all.length - 1);
  }

  remove(live: Live<T>): void {
    this.#gone.add(live);
  }

  /** The run of the highest rank that is still there. */
  top(): Live<T> | undefined {
    for (let top = this.#all[0]; top !== undefined && this.#gone.has(top); top = this.#all[0]) {
      const last = this.#all.pop();
      if (last !== undefined && this.#all.length > 0) {
        this.#all[0] = last;
        this.#sink(0);
      }
    }
    return this.#all[0];
  }
}

const eventsOf = <T>(runs: readonly Run<T>[]): Event<T>[] =>
  runs
    .flatMap((run): Event<T>[] => [
      { at: run.from, run, starts: true },
      { at: run.to, run, starts: false },
    ])
    .toSorted((one, other) => one.at - other.at || Number(one.starts) - Number(other.starts));

interface Sweep<T> {
  ranks: Ranks<T>;
  lives: Map<Run<T>, Live<T>>;
  covered: Covered<T>[];
}

const uncover = <T>({ covered }: Sweep<T>, [live, at]: [Live<T>, number]): void => {
  if (live.since !== null && live.since < at) covered.push({ run: live.run, from: live.since, to: at });
  live.since = null;
};

/** Takes the runs that end at a letter away, and adds those that start there. */
const step = <T>(sweep: Sweep<T>, { at, run, starts }: Event<T>): Live<T> | undefined => {
  if (starts) {
    const live = { run, order: sweep.lives.size, since: at };
    sweep.lives.set(run, live);
    sweep.ranks.add(live);
    return live;
  }
  const live = sweep.lives.get(run);
  if (live !== undefined) {
    uncover(sweep, [live, at]);
    sweep.ranks.remove(live);
  }
  return undefined;
};

/** Every run but the one on top is covered from where the top changed. */
const settle = <T>(sweep: Sweep<T>, { at, before }: { at: number; before: Live<T> | undefined }): void => {
  const top = sweep.ranks.top();
  if (top === before) return;
  if (before !== undefined && sweep.ranks.top() !== before && before.since === null) before.since = at;
  if (top !== undefined) uncover(sweep, [top, at]);
};

/**
 * Where each run holds letters that a run of a higher rank holds too, in time `n log n` for `n` runs: a sweep over the
 * letters, with the runs that hold the letter it is at in a heap.
 */
export const coveredIn = <T>(runs: readonly Run<T>[]): Covered<T>[] => {
  const sweep: Sweep<T> = { ranks: new Ranks(), lives: new Map(), covered: [] };
  let before: Live<T> | undefined;
  for (const event of eventsOf(runs)) {
    step(sweep, event);
    settle(sweep, { at: event.at, before });
    before = sweep.ranks.top();
  }
  return sweep.covered;
};
