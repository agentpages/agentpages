/** Items sorted by a text of each, by code unit. */
export const sortedBy = <T>(items: readonly T[], textOf: (item: T) => string): T[] => {
  const ranks = new Map(items.map(textOf).toSorted().map((text, rank) => [text, rank]));
  const rankOf = (item: T): number => Number(ranks.get(textOf(item)));
  return items.toSorted((one, other) => rankOf(one) - rankOf(other));
};
