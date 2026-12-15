/** What something makes, made when it is first asked for: a test file that makes it while it loads has every test stand for it when the code is mutated. */
export const once = <T>(make: () => T): (() => T) => {
  let made: { value: T } | undefined;
  return () => (made ??= { value: make() }).value;
};
