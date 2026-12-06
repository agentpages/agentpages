import type { PageScreen, Screen, Shell } from "../../types.js";
import { createLive } from "../live.js";
import { type Make, makeButton } from "../make.js";
import type { Part } from "../part.js";
import { createDraft } from "./draft.js";
import { createThreads } from "./threads.js";

export interface Commenting {
  shell: Shell;
  /** Closes the panel. */
  close: () => void;
}

/** The comments of the page, beside it. */
export const createPanel = (make: Make, { shell, close }: Commenting): Part<Screen> => {
  const problem = createLive(make, "alert");
  const threads = createThreads(make, shell);
  const start = createDraft(make, { shell, target: null, label: "Add a comment", action: "Comment" });
  const anonymous = make("p", { children: ["Sign in to comment."] });
  const title = make("div", { children: [make("h2", { children: ["Comments"] }), makeButton(make, ["Close", close])] });
  const element = make("aside", {
    attributes: { id: "comments", "aria-label": "Comments" },
    children: [title, threads.element, problem.element, start.element, anonymous],
  });
  const showPage = ({ comments, signedIn }: PageScreen): void => {
    threads.show(comments.threads.map((thread) => ({ ...thread, signedIn })));
    problem.show(comments.problem);
    start.show(comments.start);
    start.element.hidden = !signedIn;
    anonymous.hidden = signedIn;
  };
  return {
    element,
    show: ({ page }) => {
      element.hidden = page?.comments.shown !== true;
      if (page) showPage(page);
    },
  };
};
