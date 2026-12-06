/** Says whether the turn it belongs to is still the last one taken. */
export type Live = () => boolean;

/** Takes a turn, which ends every turn taken before it. */
export type TakeTurn = () => Live;

export const createTurns = (): TakeTurn => {
  const turns: { last?: object } = {};
  return () => {
    const turn = {};
    turns.last = turn;
    return () => turns.last === turn;
  };
};
