export interface Turns {
  /** Runs `turn` after those before it. Nothing when too many wait already. */
  take: <T>(turn: () => Promise<T>) => Promise<T> | undefined;
  /** Resolves once none is left. */
  done: () => Promise<unknown>;
}

/** Turns, of which one runs and at most `most` wait. */
export const turnsOf = (most: number): Turns => {
  const state: { taken: number; last: Promise<unknown> } = { taken: 0, last: Promise.resolve() };
  const give = (): void => {
    state.taken -= 1;
  };
  const queue = <T>(turn: () => Promise<T>): Promise<T> => {
    state.taken += 1;
    const mine = state.last.then(turn);
    state.last = mine.then(give, give);
    return mine;
  };
  return {
    take: (turn) => (state.taken > most ? undefined : queue(turn)),
    done: () => state.last,
  };
};
