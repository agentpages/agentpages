import { canChange } from "../scene/reach.js";
import type { SlideScene } from "../scene/scene.js";

/** Where a selection goes without a pointer. */
export type WalkStep = "all" | "next" | "previous" | "in" | "out";

interface Standing {
  scene: SlideScene;
  selected: string | undefined;
}

const besideIt = ({ scene, selected }: Standing): string[] => scene.within(selected === undefined ? undefined : scene.element(selected).around.at(-1)).map(({ id }) => id);

/** The element that is `by` further among those beside it, or one at the end when none is selected. */
const beside = (standing: Standing, by: 1 | -1): string | undefined => {
  const ids = besideIt(standing);
  if (standing.selected === undefined) return ids.at(by === 1 ? 0 : -1);
  return ids[ids.indexOf(standing.selected) + by];
};

const listOf = (id: string | undefined): string[] | undefined => (id === undefined ? undefined : [id]);

const WALKS: Readonly<Record<WalkStep, (standing: Standing) => string[] | undefined>> = {
  all: (standing) => besideIt(standing).filter((id) => canChange(standing.scene.element(id)) && !standing.scene.isBackdrop(id)),
  next: (standing) => listOf(beside(standing, 1)),
  previous: (standing) => listOf(beside(standing, -1)),
  in: ({ scene, selected }) => listOf(scene.within(selected === undefined ? undefined : scene.element(selected))[0]?.id),
  out: ({ scene, selected }) => {
    const around = selected === undefined ? [] : scene.element(selected).around;
    return listOf(around.at(-1)?.one.id) ?? (selected === undefined ? undefined : []);
  },
};

/** What is selected after a step from the first that is selected. Undefined when the step leads nowhere. */
export const walked = (way: WalkStep, standing: Standing): string[] | undefined => WALKS[way](standing);
