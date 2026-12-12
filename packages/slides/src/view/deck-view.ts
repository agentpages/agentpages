import type { Files, State } from "@agentpages/client";
import type { Timers } from "@agentpages/protocol";
import { make } from "../dom/make.js";
import { createPictures } from "../draw/pictures.js";
import { followDeck } from "../live/feed.js";
import { createFitting } from "./fit.js";
import { Screen } from "./screen.js";
import { Status } from "./status.js";

export interface DeckViewPorts {
  state: State;
  files: Files | undefined;
  timers: Timers;
  /** How long to wait before reading a deck anew that could not be read. */
  retryMs: number;
  openLink: (address: string) => void;
}

/** Shows a deck in an element, as it is and as it changes. */
export const mountDeckView = (parent: Element, { state, files, timers, retryMs, openLink }: DeckViewPorts): void => {
  const [pictures, fitting, status] = [createPictures(files), createFitting(), new Status(timers)];
  const screen = new Screen({ pictures, fitting, timers, openLink });
  parent.append(make("div", { attributes: { class: "deck" }, children: [screen.element, status.element] }));
  followDeck(
    { state, timers, retryMs },
    {
      show: (now) => {
        status.loaded();
        screen.show(now);
      },
      current: (isCurrent) => {
        status.current(isCurrent);
      },
    },
  );
};
