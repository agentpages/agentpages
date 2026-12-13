/** How many things of a live document may stand in each other, each in the next. */
export const MOST_DEEP = 64;

/** The deepest that a value in an op is: two levels for each thing in another, and some around and in them. */
const DEEPEST = 2 * MOST_DEEP + 10;

const inside = (value: unknown): unknown[] => (typeof value === "object" && value !== null ? Object.values(value) : []);

/** Whether some values hold others for more levels than are left. */
const isDeeper = (values: readonly unknown[], left: number): boolean => values.length > 0 && (left === 0 || isDeeper(values.flatMap(inside), left - 1));

/** Whether what was sent as ops is deeper than any ops are. Nothing that walks it level by level should be given more. */
export const isTooDeep = (asked: unknown): boolean => isDeeper([asked], DEEPEST);
