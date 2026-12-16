export const inTurn = <T, R>(items: T[], each: (item: T) => Promise<R>): Promise<R[]> =>
  items.reduce<Promise<R[]>>(async (earlier, item) => [...(await earlier), await each(item)], Promise.resolve([]));
