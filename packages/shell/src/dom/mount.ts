import { httpLink } from "../link/http.js";
import { createShell } from "../machine/shell.js";
import { createPanel } from "./comments/panel.js";
import { readCapability } from "./deployment.js";
import { embedOn } from "./frame.js";
import { createHeader } from "./header.js";
import { maker } from "./make.js";
import { createNotice } from "./notice.js";

/**
 * Fills the document the server sent with the shell, and opens the page at its address. The document holds the Store's
 * capability as JSON in the element `deployment`, and `viewer` or `anonymous` as `data-visitor` of its root.
 */
export const mountShell = (document: Document): void => {
  const make = maker(document);
  const { origin, pathname } = document.location;
  const url = `${origin}${pathname}`;
  const signedIn = document.documentElement.dataset.visitor === "viewer";
  const capability = readCapability(document);
  const stage = make("main", {});
  const link = httpLink({
    fetch,
    origin,
    timeoutMs: capability.limits.requestTimeoutMs,
    onReach: (reached) => {
      shell.reach(reached);
    },
  });
  const shell = createShell({
    link,
    url,
    capability,
    now: () => Date.now(),
    id: () => crypto.randomUUID(),
    wait: (ms) => new Promise((resolve) => { setTimeout(resolve, ms); }),
    embed: embedOn(make, { element: stage, link, url, capability }),
    show: (screen) => {
      [header, notice, panel].forEach((part) => { part.show(screen); });
    },
  });
  const header = createHeader(make, shell);
  const notice = createNotice(make, { signedIn, reload: shell.open });
  const close = (): void => {
    shell.toggleComments();
    header.button.focus();
  };
  const panel = createPanel(make, { shell, signedIn, close });
  stage.append(notice.element);
  document.body.append(header.element, stage, panel.element);
  shell.open();
};
