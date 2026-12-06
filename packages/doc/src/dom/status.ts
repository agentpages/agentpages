import type { DocStatus } from "../session/types.js";

export interface Telling extends DocStatus {
  /** Whether the document was read. */
  loaded: boolean;
  /** Whether nothing happened for a while. */
  idle: boolean;
  /** Whether the person is in the document. */
  focused: boolean;
}

/** What a person is told about a document. Nothing when all is well. */
export const wordsOf = ({ loaded, idle, focused, readOnly, saved, current, refused, notice }: Telling): string => {
  const told: [boolean, string][] = [
    [readOnly, saved ? "Read only" : "Read only. Your last changes are not saved."],
    [!loaded, idle ? "Loading…" : ""],
    [!current, "Offline, will save when reconnected"],
    [refused.length > 0, "The marked text cannot be saved. It may be too long."],
    [notice === "removed-by-other" && focused, "Someone else deleted the text you were in."],
    [notice === "kept-yours", "Someone else changed this text too. Yours was kept."],
    [!saved && idle, "Saving…"],
  ];
  return told.find(([applies]) => applies)?.[1] ?? "";
};
