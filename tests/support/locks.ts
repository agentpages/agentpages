interface Locks {
  request: <T>(name: string, ...rest: [options: object, run: (lock: object | null) => Promise<T>]) => Promise<T>;
}

/** The locks of a browser, shared by its windows. */
export const locksOf = (): Locks => {
  const taken = new Set<string>();
  return {
    request: (name, ...[, run]) => {
      if (taken.has(name)) return run(null);
      taken.add(name);
      return run({ name }).finally(() => {
        taken.delete(name);
      });
    },
  };
};
