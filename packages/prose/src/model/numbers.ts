/** The least of some numbers. Unlike `Math.min`, it takes any count of them. */
export const least = (numbers: readonly number[]): number => numbers.reduce((low, number) => Math.min(low, number), Infinity);

/** The greatest of some numbers. Unlike `Math.max`, it takes any count of them. */
export const most = (numbers: readonly number[]): number => numbers.reduce((high, number) => Math.max(high, number), -Infinity);
