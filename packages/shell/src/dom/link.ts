import type { Screen } from "../types.js";
import { type Make, makeButton } from "./make.js";
import type { Part } from "./part.js";

/**
 * Opens an address in a new tab, with no opener and no referrer, if the viewer has just clicked or typed in the shell
 * or in the page. A browser counts that as used up once a tab is opened, so each time they do opens one tab at most.
 */
export const openLink = (url: string): boolean => {
  const { isActive } = navigator.userActivation;
  if (isActive) window.open(url, "_blank", "noopener,noreferrer");
  return isActive;
};

/** The address a page asked to open, whole, as a link the viewer can click. */
export const createLink = (make: Make, dismiss: () => void): Part<Screen> => {
  const link = make("a", { attributes: { target: "_blank", rel: "noopener noreferrer" } });
  link.addEventListener("click", dismiss);
  const words = make("p", { children: ["This page wants to open ", link] });
  const element = make("div", {
    attributes: { id: "link", role: "group", "aria-label": "Link" },
    children: [words, makeButton(make, ["Dismiss", dismiss])],
  });
  return {
    element,
    show: ({ link: url }) => {
      element.hidden = url === undefined;
      if (url === undefined) return;
      link.href = url;
      link.textContent = url;
    },
  };
};
