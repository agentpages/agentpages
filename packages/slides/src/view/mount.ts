import { type Client, type ClientPorts, connect } from "@agentpages/client";
import type { Inspector } from "../check/inspector.js";
import { make } from "../dom/make.js";
import { mountDeckView } from "./deck-view.js";

const nothing = (): void => {};

/** A view that shows no deck has no slides to look at. */
const NO_DECK: Pick<Inspector, "inspect"> = { inspect: () => Promise.resolve({ seq: 0, parts: [], reports: [] }) };

const sayClosed = (element: Element): typeof NO_DECK => {
  element.append(make("p", { attributes: { role: "alert" }, children: ["This deck could not be opened. Reload the page to try again."] }));
  return NO_DECK;
};

const show = (element: Element, { client, timers }: Pick<ClientPorts, "timers"> & { client: Client }): typeof NO_DECK => {
  const { state, files, openLink = nothing, capability } = client;
  return state === undefined ? sayClosed(element) : mountDeckView(element, { state, files, timers, retryMs: capability.limits.syncIntervalMs, openLink });
};

/** The view of the type `slides`: connects to the host and shows the deck, or says that it cannot. */
export const mountSlidesView = async (element: Element, ports: ClientPorts): Promise<void> => {
  const shown: Promise<typeof NO_DECK> = connect(ports, { inspect: async ({ parts }) => (await shown).inspect(parts) }).then(
    (client) => show(element, { client, timers: ports.timers }),
    () => sayClosed(element),
  );
  await shown;
};
