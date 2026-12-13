import type { ClientPorts } from "@agentpages/client";
import { openView } from "@agentpages/parts";
import { mountDeckView } from "./deck-view.js";

const nothing = (): void => {};

/** The view of the type `slides`: connects to the host and shows the deck, or says that it cannot. */
export const mountSlidesView = (element: Element, ports: ClientPorts): Promise<void> =>
  openView(element, {
    ports,
    closed: "This deck could not be opened. Reload the page to try again.",
    show: (state, { files, openLink = nothing, capability }) => {
      mountDeckView(element, { state, files, timers: ports.timers, random: ports.random, canEdit: capability.access === "write", retryMs: capability.limits.syncIntervalMs, openLink });
    },
  });
