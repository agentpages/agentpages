export type Random = () => number;

/** Numbers that look random and are the same in every run. */
export const seeded = (seed: number): Random => {
  let state = seed + 1;
  return () => {
    state = (state * 48_271) % 2_147_483_647;
    return state / 2_147_483_647;
  };
};

/** A whole number from 0 up to a count, and not the count. */
export const below = (random: Random, count: number): number => Math.floor(random() * count);
