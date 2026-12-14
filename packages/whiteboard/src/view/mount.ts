import type { ClientPorts } from "@agentpages/client";
import { openView } from "@agentpages/parts";
import { showBoard } from "./show-board.js";

/** The view of the type `whiteboard`: connects to the host and shows the board, or says that it cannot. */
export const mountWhiteboardView = (element: Element, ports: ClientPorts): Promise<void> =>
  openView(element, {
    ports,
    closed: "This board could not be opened. Reload the page to try again.",
    show: (state, { files, capability }) => {
      showBoard(element, { state, files, timers: ports.timers, random: ports.random, canEdit: capability.access === "write" });
    },
  });
