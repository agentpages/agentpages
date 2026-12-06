/** What to tell a person of an error, on one line. */
export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error)).replaceAll(/\s+/gu, " ");

/** `error`, with what could not be done. */
export const because = (what: string, error: unknown): Error => new Error(`${what}: ${messageOf(error)}`, { cause: error });

/** What `run` returns. When it throws, the error says what could not be done. */
export const attempt = <T>(what: string, run: () => T): T => {
  try {
    return run();
  } catch (error) {
    throw because(what, error);
  }
};
