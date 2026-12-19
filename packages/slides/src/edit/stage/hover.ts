import { canMove } from "../scene/reach.js";
import { type StageParts, underPointer } from "./under.js";

/** Shows what a click would select while a mouse goes over a slide. */
export const followHover = ({ stage, edited }: StageParts): void => {
  const { element } = stage;
  const hovered = (event: PointerEvent): void => {
    const { scene } = edited;
    if (scene === undefined) return;
    const { picked, held, isGround } = underPointer(scene, { stage, edited, event });
    const over = isGround || picked === undefined ? undefined : scene.element(picked);
    element.style.cursor = over !== undefined && canMove(over) ? "move" : "";
    edited.hover(held === undefined ? over?.one.id : undefined);
  };
  element.addEventListener("pointermove", (event) => {
    if (event.buttons === 0 && event.pointerType === "mouse") hovered(event);
  });
  element.addEventListener("pointerleave", () => {
    edited.hover();
  });
};
