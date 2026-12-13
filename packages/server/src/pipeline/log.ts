import type { Logger } from "../ports/logger.js";

/** What a log says of an error: nothing it holds. */
export const causeOf = (error: unknown): string => (error instanceof Error ? error.name : typeof error);

/** Section 7.7 of the spec: a log record that cannot be written is lost, and the answer stays what it was. */
export const written = (logger: Logger, record: Parameters<Logger["log"]>[0]): Promise<unknown> =>
  Promise.resolve(record)
    .then((whole) => {
      logger.log(whole);
      return whole;
    })
    .catch((): undefined => {});
