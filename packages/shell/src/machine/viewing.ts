import type { HostEvent } from "@agentpages/host";
import { persist, persistLater } from "../asking/persist.js";
import { createTurns, type Live } from "../asking/turns.js";
import type { Embedded, Notice, Shell, ShellPorts } from "../types.js";
import type { Model } from "./model.js";
import { type Entrance, type OpenResult, readOpened } from "./opened.js";

interface Opening {
  live: Live;
  /** How many new versions in a row led to this opening. Nothing did to one the viewer asked for. */
  versions: number;
}

/** Asks for the page: at once, or later when the version the last opening got was outdated as well. */
const ask = async ({ link, url, id, wait }: ShellPorts, { live, versions }: Opening): Promise<OpenResult | undefined> => {
  const asking = { ask: () => link.open({ url, requestId: id() }), live, wait };
  const answer = await (versions > 1 ? persistLater(asking) : persist(asking));
  return answer && readOpened(answer, url);
};

/** Does what the page says of its threads: they changed, the viewer chose words for a new one, or chose one. */
const commentsHeard = (comments: Model["comments"], event: Extract<HostEvent, { kind: "comments" | "compose" | "select" }>): void => {
  if (event.kind === "comments") comments.list();
  else if (event.kind === "compose") comments.compose({ anchor: event.anchor, quote: event.quote, ...(event.tab !== undefined && { tab: event.tab }) });
  else comments.select(event.threadId);
};

/** Shows the page to the viewer and follows what becomes of it. */
export const createViewing = (ports: ShellPorts, { state, comments, links, change }: Model): Pick<Shell, "open" | "signOut"> => {
  const takeTurn = createTurns();
  const end = (notice: Notice): void => {
    state.embedded?.remove();
    change({ notice, page: undefined, embedded: undefined, link: undefined });
  };
  const enter = ({ page, signedIn, ...shown }: Entrance, versions: number): void => {
    const { title, version, access } = page;
    const embedded: Embedded = ports.embed({ ...shown, title, version }, (event) => {
      if (event.kind === "version") void reopen(embedded, versions + 1);
      else hear(event);
    });
    change({ notice: undefined, page: { title, access, signedIn }, embedded });
  };
  const open = async (versions: number): Promise<void> => {
    const live = takeTurn();
    state.embedded?.remove();
    change({ notice: "opening", embedded: undefined, link: undefined });
    const opened = await ask(ports, { live, versions });
    if (typeof opened === "string") end(opened);
    else if (opened) enter(opened, versions);
  };
  const reopen = async (embedded: Embedded, versions: number): Promise<void> => {
    const live = takeTurn();
    await embedded.close();
    if (live()) await open(versions);
  };
  const hear = (event: Exclude<HostEvent, { kind: "version" }>): void => {
    if (event.kind === "closed") end(event.error === "NotFound" ? "removed" : "private");
    else if (event.kind === "link") links.openLink(event.url);
    else if (event.kind === "unresponsive") change({ notice: "unresponsive" });
    else commentsHeard(comments, event);
  };
  const signOut = (): void => {
    takeTurn();
    state.embedded?.remove();
    change({ notice: "signed-out", embedded: undefined, link: undefined });
  };
  return { open: () => void open(0), signOut };
};
