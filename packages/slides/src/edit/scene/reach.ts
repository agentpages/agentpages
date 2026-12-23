import type { SceneElement, SlideScene } from "./scene.js";

const isFree = ({ one: { attributes } }: SceneElement): boolean => attributes.locked !== true;

/** Whether a person may change an element: neither it nor anything that it stands in is locked. */
export const canChange = (element: SceneElement): boolean => [...element.around, element].every(isFree);

const isBoundEnd = (end: object | undefined): boolean => end !== undefined && "element" in end;

/** Whether an element can go elsewhere by itself. A line that is bound to something goes where that goes. */
export const canMove = (element: SceneElement): boolean => canChange(element) && !isBoundEnd(element.one.attributes.from) && !isBoundEnd(element.one.attributes.to);

export const canResize = (element: SceneElement): boolean => canChange(element) && element.one.kind !== "line";

/** Some elements in the order in which the slide paints them. */
export const inOrder = (scene: SlideScene, ids: Iterable<string>): SceneElement[] => {
  const wanted = new Set(ids);
  return [...scene.ids].filter((id) => wanted.has(id)).map((id) => scene.element(id));
};
