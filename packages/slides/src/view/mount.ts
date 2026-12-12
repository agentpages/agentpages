import { type ClientPorts, connect } from "@agentpages/client";
import { make } from "../dom/make.js";
import { mountDeckView } from "./deck-view.js";

/** The view of the type `slides`: connects to the host and shows the deck, or says that it cannot. */
export const mountSlidesView = async (element: Element, ports: ClientPorts): Promise<void> => {
  const client = await connect(ports).catch(() => null);
  if (client?.state === undefined) {
    element.append(make("p", { attributes: { role: "alert" }, children: ["This deck could not be opened. Reload the page to try again."] }));
    return;
  }
  const { state, files, openLink, capability } = client;
  mountDeckView(element, { state, files, timers: ports.timers, retryMs: capability.limits.syncIntervalMs, openLink: (address) => void openLink?.(address) });
};
