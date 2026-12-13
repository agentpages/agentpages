import { pickedBy } from "../../arrange/select/pick.js";
import { linkAt, type Stage } from "../../view/stage.js";
import type { SlideScene } from "../scene/scene.js";
import type { EditedSlide } from "./edited-slide.js";
import { pathUnder } from "./hit.js";

/** What a pointer is over. */
export interface Under {
  /** The elements there, from the outside in. */
  path: readonly string[];
  /** What of them is selected already. */
  held: string | undefined;
  /** What a click selects. */
  picked: string | undefined;
  /** Whether a drag from here draws a frame, as there is nothing here but what all else is on. */
  isGround: boolean;
  /** The address of a link there. */
  link: string | undefined;
  /** The groups that fill the slide, which a click goes through. */
  passed: readonly string[];
}

const passedIn = (scene: SlideScene, path: readonly string[]): string[] => {
  const first = path.findIndex((id) => scene.element(id).one.kind !== "group" || !scene.isBackdrop(id));
  return path.slice(0, first === -1 ? path.length : first);
};

/** The parts that people change a slide by. */
export interface StageParts {
  stage: Stage;
  edited: EditedSlide;
}

/** What a pointer is over on a slide. */
export const underPointer = (scene: SlideScene, { stage, edited, event }: StageParts & { event: PointerEvent }): Under => {
  const path = pathUnder(stage.view, event);
  const passed = passedIn(scene, path);
  const held = path.find((id) => edited.selected.includes(id));
  const picked = held ?? pickedBy({ path, passed: passed.length }, edited.around);
  return { path, held, picked, passed, link: linkAt(event), isGround: picked === undefined || (held === undefined && scene.isBackdrop(picked)) };
};
