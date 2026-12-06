import type { HostEvent } from "@agentpages/host";
import type { Answer } from "@agentpages/protocol";
import { persist } from "../asking/persist.js";
import { createTurns } from "../asking/turns.js";
import type { Embedded, Notice, Shell, ShellPorts } from "../types.js";
import type { Model } from "./model.js";
import { type Entrance, readOpened } from "./opened.js";

const askOver =
  ({ link, url, id }: ShellPorts) =>
  (): Promise<Answer> =>
    link.open({ url, requestId: id() });

/** Shows the page to the viewer and follows what becomes of it. */
export const createViewing = (ports: ShellPorts, { state, comments, change }: Model): Pick<Shell, "open" | "signOut"> => {
  const takeTurn = createTurns();
  const end = (notice: Notice): void => {
    state.embedded?.remove();
    change({ notice, page: undefined, embedded: undefined });
  };
  const enter = ({ page: { title, version, access }, src, permissions, signedIn }: Entrance): void => {
    const embedded: Embedded = ports.embed({ src, permissions, title, version }, (event) => {
      hear(event, embedded);
    });
    change({ notice: undefined, page: { title, access, signedIn }, embedded });
    comments.list();
  };
  const open = async (): Promise<void> => {
    const live = takeTurn();
    state.embedded?.remove();
    change({ notice: "opening", embedded: undefined });
    const answer = await persist({ ask: askOver(ports), live, wait: ports.wait });
    if (answer === undefined) return;
    const opened = readOpened(answer);
    if (typeof opened === "string") end(opened);
    else enter(opened);
  };
  const reopen = async (embedded: Embedded): Promise<void> => {
    const live = takeTurn();
    await embedded.close();
    if (live()) await open();
  };
  const hear = (event: HostEvent, embedded: Embedded): void => {
    if (event.kind === "version") void reopen(embedded);
    if (event.kind === "closed") end(event.error === "NotFound" ? "removed" : "private");
    if (event.kind === "comments") comments.list();
    if (event.kind === "unresponsive") change({ notice: "unresponsive" });
  };
  const signOut = (): void => {
    takeTurn();
    end("signed-out");
  };
  return { open: () => void open(), signOut };
};
