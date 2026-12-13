import type { Files, State } from "@agentpages/client";
import type { Timers } from "@agentpages/protocol";
import { make } from "../dom/make.js";
import { createPictures } from "../draw/pictures.js";
import { editDeck } from "../edit/editor.js";
import type { StepFault } from "../live/edits.js";
import { DeckFeed } from "../live/feed.js";
import { Screen } from "./screen.js";
import { Status } from "./status.js";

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

/** Why the Store lets someone change nothing more. */
const FINAL = new Set(["Unauthenticated", "Forbidden", "NotFound"]);

const isFinal = (fault: StepFault): boolean => fault.kind === "failure" && FINAL.has(fault.failure.error);

/** Shows a deck in an element, as it is and as it changes. Who may change it can do so there. */
export const mountDeckView = (parent: Element, { state, files, timers, random, canEdit, retryMs, openLink }: DeckViewPorts): void => {
  const status = new Status(timers);
  const screen = new Screen({ pictures: createPictures(files), timers, openLink });
  parent.append(make("div", { attributes: { class: "deck" }, children: [screen.element, status.element] }));
  const feed = new DeckFeed(
    { state, timers, random, retryMs },
    {
      show: (now) => {
        status.loaded();
        screen.show(now);
      },
      current: (isCurrent) => {
        status.current(isCurrent);
      },
      refused: (fault) => {
        status.refused(isFinal(fault));
        if (isFinal(fault)) screen.stopEditing();
      },
    },
  );
  if (canEdit) {
    editDeck({ screen, feed, timers, random });
    state.watchUnsent((count) => {
      status.unsent(count);
    });
  }
  feed.follow();
};
