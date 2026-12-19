import type { Files, State } from "@agentpages/client";
import { createPictures, dataOf, make, Status } from "@agentpages/parts";
import type { Timers } from "@agentpages/protocol";
import { Inspector } from "../check/inspector.js";
import { editDeck } from "../edit/editor.js";
import { DeckFeed, type DeckNow } from "../live/feed.js";
import { Printer } from "../print/printer.js";
import { Holder } from "../still/held.js";
import { downloadsOf } from "./downloads.js";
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

/** What a host asks of a deck: how some of its slides look, and to lay them out for a file. */
export interface DeckAnswers extends Pick<Inspector, "inspect">, Pick<Printer, "print"> {}

/** Shows a deck in an element, as it is and as it changes. Who may change it can do so there. */
export const mountDeckView = (parent: Element, { state, files, timers, random, canEdit, retryMs, openLink }: DeckViewPorts): DeckAnswers => {
  const status = new Status(timers);
  const pictures = createPictures(files);
  const screen = new Screen({ pictures, timers, openLink });
  const holder = new Holder();
  const [inspector, printer] = [new Inspector({ pictures, holder }), new Printer({ pictures: createPictures(files, dataOf), holder })];
  parent.append(make("div", { attributes: { class: "deck" }, children: [screen.element, status.element, inspector.element, printer.element] }));
  if (files !== undefined) screen.bar.element.append(downloadsOf(files, (words) => { screen.say(words); }));
  const feed = new DeckFeed({ state, timers, random, retryMs }, status.following<DeckNow>({
    show: (now) => {
      screen.show(now);
      holder.show(now);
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
  return { inspect: (parts) => inspector.inspect(parts), print: (asked) => printer.print(asked) };
};
