import { httpLink } from "../link/http.js";
import { createShell } from "../machine/shell.js";
import { forgetSession, readSession } from "../session/session.js";
import { readDeployment } from "./deployment.js";
import { embedOn } from "./frame.js";
import { createLayout } from "./layout.js";
import { openLink } from "./link.js";
import { maker } from "./make.js";

/** How often a person's page asks for what changed, so that a change shows within 300 ms. */
const HEADS_MS = 200;

/**
 * Fills the document the server sent with the shell, and opens the page at its address, for the viewer whose session
 * the browser keeps. The document holds the Store's capability as JSON in the element `deployment`.
 */
export const mountShell = (document: Document): void => {
  const make = maker(document);
  const { origin, pathname } = document.location;
  const url = `${origin}${pathname}`;
  const { capability } = readDeployment(document);
  const session = readSession();
  const stage = make("main", {});
  const link = httpLink({
    fetch,
    origin,
    session,
    timeoutMs: capability.limits.requestTimeoutMs,
    onReach: (reached) => {
      shell.reach(reached);
    },
    onSignedOut: () => {
      forgetSession(session);
      shell.signOut();
    },
  });
  const shell = createShell({
    link,
    url,
    capability,
    now: () => Date.now(),
    id: () => crypto.randomUUID(),
    wait: (ms) => new Promise((resolve) => { setTimeout(resolve, ms); }),
    embed: embedOn(make, { element: stage, link, url, capability, intervalMs: HEADS_MS }),
    openLink,
    show: (screen) => {
      layout.show(screen);
    },
  });
  const layout = createLayout(make, { shell, stage, hasSession: session !== undefined });
  document.body.append(...layout.elements);
  shell.open();
};
