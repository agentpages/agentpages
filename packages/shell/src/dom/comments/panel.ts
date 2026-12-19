import type { PageScreen, Screen, Shell } from "../../types.js";
import { createLive } from "../live.js";
import { type Make, makeButton } from "../make.js";
import type { Part } from "../part.js";
import { createDraft } from "./draft.js";
import { wordsShown } from "./thread.js";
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
  const on = make("blockquote", {});
  const drop = makeButton(make, ["On the whole page", () => { shell.compose(); }]);
  const chosen = make("div", { attributes: { class: "chosen" }, children: [on, drop] });
  start.element.prepend(chosen);
  const anonymous = make("p", { children: ["Sign in to comment."] });
  const title = make("div", { children: [make("h2", { children: ["Comments"] }), makeButton(make, ["Close", close])] });
  const element = make("aside", {
    attributes: { id: "comments", "aria-label": "Comments" },
    children: [title, threads.element, problem.element, start.element, anonymous],
  });
  /** Shows the words the comment is on, and puts the viewer in its box when they are new. */
  const showChosen = (words: string): void => {
    const isNew = words !== on.textContent;
    on.textContent = words;
    if (isNew) start.focus();
  };
  const showPage = ({ comments, signedIn }: PageScreen): void => {
    threads.show(comments.threads.map((thread) => ({ ...thread, signedIn, selected: thread.thread.id === comments.selected })));
    problem.show(comments.problem);
    start.show(comments.start);
    const { quote } = comments.start;
    chosen.hidden = quote === undefined;
    if (quote === undefined) on.textContent = "";
    else showChosen(wordsShown(quote));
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
