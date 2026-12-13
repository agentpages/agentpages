/** The least that two dots are apart, in px of the view. From twice as much on, there is room for others between them. */
const CLOSEST = 14;

/** How far apart the dots are at 100%, where none are between them. */
const APART = 28;

/**
 * The dots at a scale: how many px they are apart, and how much is seen of those that came last, from 0 to 1. So dots come
 * and go between the others while a person zooms, and what stays is never too close or too far apart.
 */
export const dotsAt = (scale: number): { apart: number; fresh: number } => {
  const doublings = Math.floor(Math.log2((APART * scale) / CLOSEST));
  const apart = (APART * scale) / 2 ** doublings;
  return { apart, fresh: apart / CLOSEST - 1 };
};
