import type { Make } from "./make.js";
import type { Part } from "./part.js";

/** Words a screen reader reads out when they change, and only then. Nothing is shown as no words. */
export const createLive = (make: Make, role: "status" | "alert"): Part<string | undefined> => {
  const element = make("p", { attributes: { role } });
  return {
    element,
    show: (words = "") => {
      if (element.textContent !== words) element.textContent = words;
    },
  };
};
