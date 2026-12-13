import type { Cancel, Here, Present } from "@agentpages/protocol";

/** One view of a page. */
export interface Onlooker {
  pageId: string;
  key: string;
}

/** What a view shows, and who shows it: `person` is the id of the viewer on the page, or nothing for one who is not signed in. */
export interface Appearance extends Pick<Present, "name" | "data"> {
  person?: string;
}

/** A view that is there. `isSet` is whether it shows something, and `person` who did. */
export interface Attendee extends Pick<Here, "isSet">, Pick<Appearance, "person"> {
  key: string;
}

/** What a view sees. */
export interface Seen extends Pick<Here, "mark" | "others" | "isSet"> {
  /** Whether no other view is there, not even one that shows nothing. */
  isAlone: boolean;
}

/**
 * Which views of each page are present. Nothing in it is saved. Every function returns at once, so one that reaches
 * other processes tells them behind the caller's back, and answers from what they last told it.
 */
export interface Presences {
  /** Keeps a view there until the function it returns was called, and `lingerMs` longer. A view can stay several times at once. */
  stay(seat: Onlooker): (lingerMs: number) => void;
  /** Shows a view that stays to the others of its page, in place of what it showed before. */
  set(seat: Onlooker, shown: Appearance): void;
  /** Takes what a view shows from the others. */
  unset(seat: Onlooker): void;
  /** Every view that is there, in the order in which they came. */
  attending(pageId: string): Attendee[];
  /** What a view sees. Its `mark` is another whenever its `others` are. */
  read(seat: Onlooker): Seen;
  /** Calls `changed` whenever a view of the page comes, or shows or sees something else, until cancelled. */
  watch(pageId: string, changed: () => void): Cancel;
}
