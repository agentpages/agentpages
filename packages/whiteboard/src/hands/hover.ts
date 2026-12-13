import type { BoardTool } from "./tools.js";
import type { HandsPorts } from "./ports.js";
import { underAt } from "./under.js";

/** Outlines what a click would select while a mouse goes over a board. */
export const followHover = ({ canvas, session, tool }: HandsPorts & { tool: () => BoardTool }): void => {
  canvas.element.addEventListener("pointermove", (event) => {
    if (event.buttons !== 0 || event.pointerType !== "mouse") return;
    session.hover(tool() === "select" ? underAt(session, canvas.pointerAt(event).element).picked : undefined);
  });
  canvas.element.addEventListener("pointerleave", () => {
    session.hover();
  });
};
