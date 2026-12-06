import type { HostEvent } from "@agentpages/host";
import { persist } from "../asking/persist.js";
import { createTurns } from "../asking/turns.js";
import type { Notice, ShellPorts } from "../types.js";
import type { Model } from "./model.js";
import { type Entrance, readOpened } from "./opened.js";

/** Shows the page to the viewer and follows what becomes of it. The returned function opens it, anew if it is open. */
export const createViewing = (ports: ShellPorts, { state, comments, change }: Model): (() => Promise<void>) => {
  const { link, url, id, wait } = ports;
  const takeTurn = createTurns();
  const end = (notice: Notice): void => {
    state.embedded?.remove();
    change({ notice, page: undefined, embedded: undefined });
  };
  const enter = ({ page, src, permissions }: Entrance): void => {
    const embedded = ports.embed({ src, permissions, title: page.title, version: page.version }, hear);
    change({ notice: undefined, page, embedded });
    comments.list();
  };
  const open = async (): Promise<void> => {
    const live = takeTurn();
    state.embedded?.remove();
    change({ notice: "opening", embedded: undefined });
    const answer = await persist({ ask: () => link.open({ url, requestId: id() }), live, wait });
    if (answer === undefined) return;
    const opened = readOpened(answer);
    if (opened.kind === "page") enter(opened);
    else end(opened.notice);
  };
  const reopen = async (): Promise<void> => {
    const live = takeTurn();
    await state.embedded?.close();
    if (live()) await open();
  };
  const hear = (event: HostEvent): void => {
    if (event.kind === "version") void reopen();
    if (event.kind === "closed") end(event.error === "NotFound" ? "removed" : "private");
    if (event.kind === "comments") comments.list();
    if (event.kind === "unresponsive") change({ notice: "unresponsive" });
  };
  return open;
};
