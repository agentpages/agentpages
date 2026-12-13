interface Locks {
  request: <T>(name: string, ...rest: [options: { ifAvailable?: boolean }, run: (lock: object | null) => Promise<T>]) => Promise<T>;
}

/** The locks of a browser, shared by its windows. */
export const locksOf = (): Locks => {
  const taken = new Set<string>();
  return {
    request: (name, ...[{ ifAvailable = false }, run]) => {
      if (taken.has(name)) return ifAvailable ? run(null) : new Promise(() => {});
      taken.add(name);
      return run({ name }).finally(() => {
        taken.delete(name);
      });
    },
  };
};
