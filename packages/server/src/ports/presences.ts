import type { Cancel, Here, Present } from "@agentpages/protocol";

/** One view of a page. */
export interface Onlooker {
  pageId: string;
  key: string;
}

/**
 * Which views of each page are present. Nothing in it is saved. Every function returns at once, so one that reaches
 * other processes tells them behind the caller's back, and answers from what they last told it.
 */
export interface Presences {
  /** Keeps a view there until the function it returns was called, and 5 seconds longer. A view can stay several times at once. */
  stay(seat: Onlooker): Cancel;
  /** Shows a view that stays to the others of its page, in place of what it showed before. */
  set(seat: Onlooker, shown: Pick<Present, "name" | "data">): void;
  /** What a view sees. Its `mark` is another whenever its `others` are. */
  read(seat: Onlooker): Pick<Here, "mark" | "others" | "isSet">;
  /** Calls `changed` whenever what a view sees is another, until cancelled. */
  watch(seat: Onlooker, changed: () => void): Cancel;
}
