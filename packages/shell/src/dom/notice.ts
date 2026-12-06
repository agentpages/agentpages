import type { Notice, Screen } from "../types.js";
import { createLive } from "./live.js";
import { type Make, makeButton } from "./make.js";
import type { Part } from "./part.js";

export interface Noticing {
  /** Whether the browser keeps a session, so that signing in would change nothing. */
  hasSession: boolean;
  reload: () => void;
}

const PRIVATE = "This page is private.";

const SIGN_IN = "Open the sign-in link that agentpages printed, then reload.";

const WORDS: Readonly<Record<Notice, string>> = {
  opening: "Opening…",
  reconnecting: "Reconnecting…",
  private: PRIVATE,
  "not-found": "There is no page at this address.",
  removed: "This page was removed.",
  "signed-out": `You are signed out. ${SIGN_IN}`,
  unresponsive: "This page stopped responding.",
  failed: "This page could not be opened.",
};

const RELOADABLE: ReadonlySet<Notice | undefined> = new Set<Notice>(["unresponsive", "failed"]);

/** What the viewer is told in place of the page, or above it. */
export const createNotice = (make: Make, { hasSession, reload }: Noticing): Part<Screen> => {
  const words = hasSession ? WORDS : { ...WORDS, private: `${PRIVATE} ${SIGN_IN}` };
  const status = createLive(make, "status");
  const button = makeButton(make, ["Reload", reload]);
  const element = make("div", { children: [status.element, button] });
  return {
    element,
    show: ({ notice }) => {
      status.show(notice && words[notice]);
      button.hidden = !RELOADABLE.has(notice);
      element.dataset.notice = notice ?? "none";
    },
  };
};
