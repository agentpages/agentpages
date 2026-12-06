import type { PageInfo } from "@agentpages/protocol";
import type { Screen, Shell, ThreadScreen } from "../types.js";
import { type Make, makeButton } from "./make.js";
import type { Part } from "./part.js";

const NAME = "agentpages";

const ACCESS: Readonly<Record<PageInfo["access"], string>> = {
  private: "Private",
  "link-read": "Anyone with the link can view",
  "link-write": "Anyone with the link can edit",
};

const isOpen = ({ thread }: ThreadScreen): boolean => thread.status === "open";

const commentsLabel = (open: number): string => (open === 0 ? "Comments" : `Comments (${String(open)})`);

/** The title of the page, who can see it, and the button of the comments. */
export const createHeader = (make: Make, shell: Shell): Part<Screen> & { button: HTMLButtonElement } => {
  const title = make("h1", {});
  const access = make("p", {});
  const button = makeButton(make, [commentsLabel(0), shell.toggleComments]);
  button.setAttribute("aria-controls", "comments");
  return {
    element: make("header", { children: [title, access, button] }),
    button,
    show: ({ page }) => {
      title.textContent = page?.title ?? NAME;
      title.ownerDocument.title = title.textContent;
      access.textContent = page ? ACCESS[page.access] : "";
      button.hidden = page === undefined;
      button.textContent = commentsLabel(page?.comments.threads.filter(isOpen).length ?? 0);
      button.setAttribute("aria-expanded", String(page?.comments.shown ?? false));
    },
  };
};
