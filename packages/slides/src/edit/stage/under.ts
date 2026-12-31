import { pickedBy } from "@agentpages/parts";
import { linkAt, type Stage } from "../../view/stage.js";
import type { SlideScene } from "../scene/scene.js";
import type { EditedSlide } from "./edited-slide.js";
import { pathUnder } from "./hit.js";

/** What a pointer is over, beside what a click there selects. */
interface Hit {
  /** The elements there, from the outside in. */
  path: readonly string[];
  /** What of them is selected already. */
  held: string | undefined;
  /** The address of a link there. */
  link: string | undefined;
  /** The groups that fill the slide, which a click goes through. */
  passed: readonly string[];
}

/** What a pointer is over, and what a click selects. A drag from the ground draws a frame, as there is nothing there but what all else is on. */
export type Under = Hit & ({ isGround: true; picked: string | undefined } | { isGround: false; picked: string });

/** What a pointer is over where it moves something. */
export type Moved = Extract<Under, { isGround: false }>;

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
  const hit = { path, held, passed, link: linkAt(event) };
  return picked === undefined || (held === undefined && scene.isBackdrop(picked)) ? { ...hit, isGround: true, picked } : { ...hit, isGround: false, picked };
};
