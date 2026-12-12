/** What Yjs holds that is no part of a document. */
export class Unreadable extends Error {}

export const unreadable = (what: string): Unreadable => new Unreadable(`A document has no ${what}.`);
