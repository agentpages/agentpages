import { type BoardChange, followBoard } from "@agentpages/board";
import type { State } from "@agentpages/client";
import { BOARD, type Cancel, MAIN } from "@agentpages/protocol";
import * as Y from "yjs";

interface BoardFollower {
  /** Called with the whole board once it was read, and after each change of it. */
  show: (change: BoardChange) => void;
  /** Whether what others write arrives. */
  current: (isCurrent: boolean) => void;
}

const nothing: Cancel = () => {};

/** Follows the live document of a board. */
export const followLiveBoard = (state: State, { show, current }: BoardFollower): void => {
  let yjs = new Y.Doc();
  let stop = nothing;
  state.live({ collection: BOARD, id: MAIN }).follow({
    reset: (bytes) => {
      stop();
      yjs = new Y.Doc();
      if (bytes !== null) Y.applyUpdate(yjs, bytes);
      stop = followBoard(yjs, show);
    },
    merge: (update) => {
      Y.applyUpdate(yjs, update);
    },
    current,
  });
};
