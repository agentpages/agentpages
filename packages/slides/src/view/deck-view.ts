import type { Files, State } from "@agentpages/client";
import { createPictures, make, Status } from "@agentpages/parts";
import type { Timers } from "@agentpages/protocol";
import { editDeck } from "../edit/editor.js";
import { DeckFeed, type DeckNow } from "../live/feed.js";
import { Screen } from "./screen.js";

export interface DeckViewPorts {
  state: State;
  files: Files | undefined;
  timers: Timers;
  random: () => number;
  /** Whether the person may change the deck. */
  canEdit: boolean;
  /** How long to wait before reading a deck anew that could not be read. */
  retryMs: number;
  openLink: (address: string) => unknown;
}

/** Shows a deck in an element, as it is and as it changes. Who may change it can do so there. */
export const mountDeckView = (parent: Element, { state, files, timers, random, canEdit, retryMs, openLink }: DeckViewPorts): void => {
  const status = new Status(timers);
  const screen = new Screen({ pictures: createPictures(files), timers, openLink });
  parent.append(make("div", { attributes: { class: "deck" }, children: [screen.element, status.element] }));
  const feed = new DeckFeed({ state, timers, random, retryMs }, status.following<DeckNow>({
    show: (now) => {
      screen.show(now);
    },
    closed: () => {
      screen.stopEditing();
    },
  }));
  if (canEdit) {
    editDeck({ screen, feed, timers, random });
    state.watchUnsent((count, answered) => {
      status.unsent(count, answered);
    });
  }
  feed.follow();
};
