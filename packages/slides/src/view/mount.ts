import type { ClientPorts } from "@agentpages/client";
import { openView } from "@agentpages/parts";
import type { Inspector } from "../check/inspector.js";
import { mountDeckView } from "./deck-view.js";

const nothing = (): void => {};

/** A view that shows no deck has no slides to look at. */
const NO_DECK: Pick<Inspector, "inspect"> = { inspect: () => Promise.resolve({ seq: 0, parts: [], reports: [] }) };

/** The view of the type `slides`: connects to the host and shows the deck, or says that it cannot. */
export const mountSlidesView = async (element: Element, ports: ClientPorts): Promise<void> => {
  let answerWith: (inspector: typeof NO_DECK) => void = nothing;
  const shown = new Promise<typeof NO_DECK>((resolve) => {
    answerWith = resolve;
  });
  await openView(element, {
    ports,
    handlers: { inspect: async ({ parts }) => (await shown).inspect(parts) },
    closed: "This deck could not be opened. Reload the page to try again.",
    show: (state, { files, openLink = nothing, capability }) => {
      answerWith(mountDeckView(element, { state, files, timers: ports.timers, random: ports.random, canEdit: capability.access === "write", retryMs: capability.limits.syncIntervalMs, openLink }));
    },
  });
  answerWith(NO_DECK);
};
