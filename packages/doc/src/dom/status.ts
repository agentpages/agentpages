import type { Cancel, Timers } from "@agentpages/protocol";
import type { TooLarge } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import type { DocStatus } from "../session/types.js";

/** How long a person waits for something before they are told of it. */
const PATIENCE_MS = 2000;

/** How a document is, and what the person is to know of it. */
export interface Telling extends DocStatus {
  /** Whether the document was read. */
  loaded: boolean;
  /** Whether it holds something this editor does not know. */
  foreign: boolean;
  /** What the person just did that was too large to be done. */
  stopped: TooLarge | "decision" | undefined;
}

/** What a person is told about a document. Nothing when all is well. */
const wordsOf = ({ readOnly, loaded, current, foreign, stopped, saved, notices }: Telling, isLong: boolean): string => {
  const told: [boolean, string][] = [
    [readOnly && !saved, "Read only. Your last changes are not saved."],
    [!loaded, isLong ? "Loading…" : ""],
    [foreign, "This page is newer than its editor. Reload to write."],
    [stopped === "block", "That block is too large to be saved at once. Shorten it, or split it, and try again."],
    [stopped === "row", "That row is too large to be saved at once. Shorten it, or split its merged cells, and try again."],
    [stopped === "decision", "That decision is too large to be saved at once. Accept or reject one suggestion at a time."],
    [!current, readOnly ? "Offline" : "Offline, will save when reconnected"],
    [notices.length > 0, notices.join(" ")],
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
