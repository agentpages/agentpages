import type { Screen } from "../../types.js";
import { type Make, makeButton } from "../make.js";
import { createLive } from "../live.js";
import type { Part } from "../part.js";
import type { Commenting } from "./commenting.js";
import { createDraft } from "./draft.js";
import { createThreads } from "./threads.js";

/** The comments of the page, beside it. */
export const createPanel = (make: Make, commenting: Commenting): Part<Screen> => {
  const { shell, signedIn, close } = commenting;
  const problem = createLive(make, "alert");
  const threads = createThreads(make, commenting);
  const start = createDraft(make, { shell, target: null, label: "Add a comment", action: "Comment" });
  const anonymous = make("p", { children: ["Sign in to comment."] });
  const element = make("aside", {
    attributes: { id: "comments", "aria-label": "Comments" },
    children: [
      make("div", { children: [make("h2", { children: ["Comments"] }), makeButton(make, ["Close", close])] }),
      threads.element,
      problem.element,
      signedIn ? start.element : anonymous,
    ],
  });
  return {
    element,
    show: ({ page }) => {
      element.hidden = page?.comments.shown !== true;
      if (page === undefined) return;
      threads.show(page.comments.threads);
      problem.show(page.comments.problem);
      start.show(page.comments.start);
    },
  };
};
