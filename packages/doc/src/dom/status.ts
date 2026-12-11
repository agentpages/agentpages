import type { Cancel, Timers } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { DocStatus } from "../session/types.js";

/** How long a person waits for something before they are told of it. */
const PATIENCE_MS = 2000;

interface Telling {
  status: DocStatus;
  /** Whether the document was read. */
  loaded: boolean;
  /** Whether the person is in the document. */
  focused: boolean;
}

/** What a person is told about a document. Nothing when all is well. */
const wordsOf = ({ status: { readOnly, saved, current, refused, notice }, loaded, focused }: Telling, isLong: boolean): string => {
  const told: [boolean, string][] = [
    [readOnly && !saved, "Read only. Your last changes are not saved."],
    [!loaded, isLong ? "Loading…" : ""],
    [!current, readOnly ? "Offline" : "Offline, will save when reconnected"],
    [refused.length > 0, "The marked text cannot be saved. It may be too long."],
    [notice === "removed-by-other" && focused, "Someone else deleted the text you were in."],
    [notice === "kept-yours", "Someone else changed this text too. Yours was kept."],
    [!saved && isLong, "Saving…"],
  ];
  return told.find(([applies]) => applies)?.[1] ?? "";
};

export interface StatusLine {
  /** Says what there is to say about a document as it is now. */
  show(doc: Node, telling: Telling): void;
  close(): void;
}

/** Says in an element how a document is. What may be over soon, it says once the document has not changed for a while. */
export const createStatusLine = (element: HTMLElement, timers: Timers): StatusLine => {
  let last: Node | undefined;
  let isLong: boolean;
  let say: () => void;
  const wait = (): Cancel =>
    timers.after(PATIENCE_MS, () => {
      isLong = true;
      say();
    });
  let stop = wait();
  return {
    show: (doc, telling) => {
      if (doc !== last) {
        stop();
        isLong = false;
        stop = wait();
      }
      last = doc;
      say = () => {
        const words = wordsOf(telling, isLong);
        if (element.textContent !== words) element.textContent = words;
      };
      say();
    },
    close: () => {
      stop();
    },
  };
};
