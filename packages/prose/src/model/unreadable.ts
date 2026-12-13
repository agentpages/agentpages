/** What Yjs holds that is no part of a document. */
export class Unreadable extends Error {}

/** What a read gives, where a value that the schema has not cannot be read. */
export const valid = <T>(read: () => T): T => {
  try {
    return read();
  } catch (error) {
    throw error instanceof RangeError ? new Unreadable(error.message) : error;
  }
};

/** What a read gives, or why it cannot be read. Any other error is a fault of the reader, and is thrown. */
export const readOr = <T>(read: () => T): T | Unreadable => {
  try {
    return read();
  } catch (error) {
    if (error instanceof Unreadable) return error;
    throw error;
  }
};

export const unreadable = (what: string): Unreadable => new Unreadable(`A document has no ${what}.`);
