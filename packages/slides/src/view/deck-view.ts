import type { Files, State } from "@agentpages/client";
import { createPictures, make, Status } from "@agentpages/parts";
import type { Timers } from "@agentpages/protocol";
import { Inspector } from "../check/inspector.js";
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

/** Shows a deck in an element, as it is and as it changes. Who may change it can do so there. Returns what looks closer at some of its slides. */
export const mountDeckView = (parent: Element, { state, files, timers, random, canEdit, retryMs, openLink }: DeckViewPorts): Inspector => {
  const status = new Status(timers);
  const pictures = createPictures(files);
  const inspector = new Inspector(pictures);
  const screen = new Screen({ pictures, timers, openLink });
  parent.append(make("div", { attributes: { class: "deck" }, children: [screen.element, status.element, inspector.element] }));
  const feed = new DeckFeed({ state, timers, random, retryMs }, status.following<DeckNow>({
    show: (now) => {
      screen.show(now);
      inspector.show(now);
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
  return inspector;
};
