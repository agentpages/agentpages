import type { Cancel, Timers } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { DocStatus } from "../session/types.js";

/** How long a person waits for something before they are told of it. */
const PATIENCE_MS = 2000;

interface Telling extends DocStatus {
  /** Whether the document was read. */
  loaded: boolean;
  /** Whether it holds something this editor does not know. */
  foreign: boolean;
  /** Whether what the person just did was too large to be done. */
  stopped: boolean;
}

/** What a person is told about a document. Nothing when all is well. */
const wordsOf = ({ readOnly, loaded, current, foreign, stopped, saved }: Telling, isLong: boolean): string => {
  const told: [boolean, string][] = [
    [readOnly && !saved, "Read only. Your last changes are not saved."],
    [!loaded, isLong ? "Loading…" : ""],
    [foreign, "This page is newer than its editor. Reload to write."],
    [stopped, "That is too large to be saved at once. Shorten it, or split the merged cells of its row, and try again."],
    [!current, readOnly ? "Offline" : "Offline, will save when reconnected"],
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
