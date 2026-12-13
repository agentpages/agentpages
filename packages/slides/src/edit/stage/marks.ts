import { aroundAll } from "../../arrange/geometry/area.js";
import { levelArea, type TurnedArea } from "../../arrange/geometry/turn.js";
import { NO_MARKS, type Overlay, type OverlayMarks, type Projection } from "../../arrange/overlay/overlay.js";
import type { SlideView } from "../../draw/slide-view.js";
import type { ActNow } from "../act/act.js";
import { canResize } from "../scene/reach.js";
import type { SlideScene } from "../scene/scene.js";

/** A slide that is shown, and what is shown over it. */
export interface MarkedStage {
  view: SlideView;
  overlay: Overlay;
}

/** What a person has to do with on a slide. */
interface Marked {
  scene: SlideScene | undefined;
  selected: readonly string[];
  /** What the pointer is over and a click would select. */
  hovered: string | undefined;
  /** What is being done. */
  doing: ActNow | undefined;
}

/** The box of the handles. There is none while something is done, so that the thing itself is seen, nor on what cannot be resized. */
const gripOn = (areas: readonly TurnedArea[], canChange: boolean): OverlayMarks["grip"] => {
  const [first] = areas;
  if (first === undefined || !canChange) return undefined;
  const isOne = areas.length === 1;
  return { area: isOne ? first : { ...aroundAll(areas.map(levelArea)), angle: 0 }, canTurn: isOne };
};

const marksOn = ({ scene, selected, hovered, doing }: Marked): OverlayMarks => {
  if (scene === undefined) return NO_MARKS;
  const outlines = selected.map((id) => scene.areaOf(id));
  return {
    ...NO_MARKS,
    hover: hovered === undefined ? [] : [scene.areaOf(hovered)],
    outlines,
    grip: gripOn(outlines, doing === undefined && selected.every((id) => canResize(scene.element(id)))),
    ...doing?.marks,
  };
};

const projectionOn = ({ overlay: { element }, view }: MarkedStage): Projection => {
  const { origin, scale } = view.layout();
  const { left, top } = element.getBoundingClientRect();
  return { scale, origin: { x: origin.x - left, y: origin.y - top } };
};

/** Shows over a slide what is selected on it and what is done to that. */
export const showMarks = (on: MarkedStage, marked: Marked): void => {
  on.overlay.show(marksOn(marked), projectionOn(on));
};
