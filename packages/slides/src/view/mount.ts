import { type Client, type ClientPorts, connect } from "@agentpages/client";
import { make } from "../dom/make.js";
import { type DeckAnswers, mountDeckView } from "./deck-view.js";

const nothing = (): void => {};

/** A view that shows no deck has no slides to look at, or to lay out. */
const NO_DECK: DeckAnswers = {
  inspect: () => Promise.resolve({ seq: 0, parts: [], reports: [] }),
  print: () => Promise.resolve({ seq: 0, parts: [], sheets: [], sheet: { width: 1, height: 1 }, losses: [] }),
};

const sayClosed = (element: Element): DeckAnswers => {
  element.append(make("p", { attributes: { role: "alert" }, children: ["This deck could not be opened. Reload the page to try again."] }));
  return NO_DECK;
};

const show = (element: Element, { client, timers }: Pick<ClientPorts, "timers"> & { client: Client }): DeckAnswers => {
  const { state, files, openLink = nothing, capability } = client;
  return state === undefined ? sayClosed(element) : mountDeckView(element, { state, files, timers, retryMs: capability.limits.syncIntervalMs, openLink });
};

/** The view of the type `slides`: connects to the host and shows the deck, or says that it cannot. */
export const mountSlidesView = async (element: Element, ports: ClientPorts): Promise<void> => {
  const shown: Promise<DeckAnswers> = connect(ports, {
    inspect: async ({ parts }) => (await shown).inspect(parts),
    print: async (asked) => (await shown).print(asked),
  }).then(
    (client) => show(element, { client, timers: ports.timers }),
    () => sayClosed(element),
  );
  await shown;
};
