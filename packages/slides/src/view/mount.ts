import type { ClientPorts } from "@agentpages/client";
import { openView } from "@agentpages/parts";
import type { DeckAnswers } from "./answers.js";
import { mountDeckView } from "./deck-view.js";

const nothing = (): void => {};

/** A view that shows no deck has no slides to look at, or to lay out. */
const NO_DECK: DeckAnswers = {
  inspect: () => Promise.resolve({ seq: 0, parts: [], reports: [] }),
  print: () => Promise.resolve({ seq: 0, parts: [], sheets: [], sheet: { width: 1, height: 1 }, losses: [] }),
  export: () => Promise.reject(new Error("There is no deck to make a file of.")),
};

/** The view of the type `slides`: connects to the host and shows the deck, or says that it cannot. */
export const mountSlidesView = async (element: Element, ports: ClientPorts): Promise<void> => {
  let answerWith: (deck: DeckAnswers) => void = nothing;
  const shown = new Promise<DeckAnswers>((resolve) => {
    answerWith = resolve;
  });
  await openView(element, {
    ports,
    handlers: {
      inspect: async ({ parts }) => (await shown).inspect(parts),
      print: async (asked) => (await shown).print(asked),
      export: async (asked) => (await shown).export(asked),
    },
    closed: "This deck could not be opened. Reload the page to try again.",
    show: (state, { files, openLink = nothing, capability }) => {
      answerWith(mountDeckView(element, { state, files, timers: ports.timers, random: ports.random, canEdit: capability.access === "write", retryMs: capability.limits.syncIntervalMs, openLink }));
    },
  });
  answerWith(NO_DECK);
};
