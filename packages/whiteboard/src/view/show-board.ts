import type { BoardChange } from "@agentpages/board";
import type { Files, State } from "@agentpages/client";
import { createPictures, Status } from "@agentpages/parts";
import type { Timers } from "@agentpages/protocol";
import { LiveBoard } from "../live/live-board.js";
import { CarriedFiles } from "../steps/carried.js";
import { BoardView } from "./board-view.js";

interface ShownBoardPorts {
  state: State;
  files: Files | undefined;
  timers: Timers;
  random: () => number;
  /** Whether the person may change the board. */
  canEdit: boolean;
}

const nothing = (): void => {};

/** Shows a board in an element, as it is and as it changes. Who may change it can do so there. */
export const showBoard = (parent: Element, { state, random, canEdit, timers, files }: ShownBoardPorts): void => {
  const status = new Status(timers);
  const pictures = createPictures(files);
  const view = new BoardView({ pictures, timers });
  parent.append(view.element, status.element);
  let stop = nothing;
  const live = new LiveBoard({ state, random }, status.following<BoardChange>({
    show: (change) => {
      view.show(change);
    },
    closed: () => {
      stop();
    },
  }));
  if (canEdit) {
    stop = view.edit({ live, timers, carried: new CarriedFiles({ files, pictures, random }), tell: (words) => { status.tell(words); } });
    state.watchUnsent((count, answered) => {
      status.unsent(count, answered);
    });
  }
  live.follow();
};
