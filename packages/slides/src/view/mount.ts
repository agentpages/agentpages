import { type Client, type ClientPorts, connect } from "@agentpages/client";
import { make } from "../dom/make.js";
import { mountDeckView } from "./deck-view.js";

const nothing = (): void => {};

const sayClosed = (element: Element): void => {
  element.append(make("p", { attributes: { role: "alert" }, children: ["This deck could not be opened. Reload the page to try again."] }));
};

const show = (element: Element, { client, timers, random }: Pick<ClientPorts, "timers" | "random"> & { client: Client }): void => {
  const { state, files, openLink = nothing, capability } = client;
  if (state === undefined) sayClosed(element);
  else mountDeckView(element, { state, files, timers, random, canEdit: capability.access === "write", retryMs: capability.limits.syncIntervalMs, openLink });
};

/** The view of the type `slides`: connects to the host and shows the deck, or says that it cannot. */
export const mountSlidesView = async (element: Element, ports: ClientPorts): Promise<void> => {
  const [connected] = await Promise.allSettled([connect(ports)]);
  if (connected.status === "rejected") sayClosed(element);
  else show(element, { client: connected.value, timers: ports.timers, random: ports.random });
};
