import type { Files, State } from "@agentpages/client";
import type { Timers } from "@agentpages/protocol";
import { Inspector } from "../check/inspector.js";
import { make } from "../dom/make.js";
import { createPictures, dataOf } from "../draw/pictures.js";
import { followDeck } from "../live/feed.js";
import { Printer } from "../print/printer.js";
import { Holder } from "../still/held.js";
import { Screen } from "./screen.js";
import { Status } from "./status.js";

export interface DeckViewPorts {
  state: State;
  files: Files | undefined;
  timers: Timers;
  /** How long to wait before reading a deck anew that could not be read. */
  retryMs: number;
  openLink: (address: string) => unknown;
}

/** What a host asks of a deck: how some of its slides look, and to lay them out for a file. */
export interface DeckAnswers extends Pick<Inspector, "inspect">, Pick<Printer, "print"> {}

/** Shows a deck in an element, as it is and as it changes. */
export const mountDeckView = (parent: Element, { state, files, timers, retryMs, openLink }: DeckViewPorts): DeckAnswers => {
  const status = new Status(timers);
  const pictures = createPictures(files);
  const screen = new Screen({ pictures, timers, openLink });
  const holder = new Holder();
  const [inspector, printer] = [new Inspector({ pictures, holder }), new Printer({ pictures: createPictures(files, dataOf), holder })];
  parent.append(make("div", { attributes: { class: "deck" }, children: [screen.element, status.element, inspector.element, printer.element] }));
  followDeck(
    { state, timers, retryMs },
    {
      show: (now) => {
        status.loaded();
        screen.show(now);
        holder.show(now);
      },
      current: (isCurrent) => {
        status.current(isCurrent);
      },
    },
  );
  return { inspect: (parts) => inspector.inspect(parts), print: (asked) => printer.print(asked) };
};
