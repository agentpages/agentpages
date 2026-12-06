/** What to tell a person of an error, on one line. */
export const messageOf = (error: unknown): string =>
  String(error)
    .replace(/\w*Error[^:]*: /u, "")
    .replaceAll(/\s+/gu, " ");

/** `error`, with what could not be done. */
export const because = (what: string, cause: unknown): Error => new Error(`${what}: ${messageOf(cause)}`);

/** What `run` returns. When it throws, the error says what could not be done. */
export const attempt = <T>(what: string, run: () => T): T => {
  try {
    return run();
  } catch (error) {
    throw because(what, error);
  }
};
