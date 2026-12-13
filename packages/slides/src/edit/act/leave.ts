import { INHERITED, type Style } from "@agentpages/deck";
import { movedBy, type Point } from "../../arrange/geometry/area.js";
import { standingOn } from "../scene/ground.js";
import type { SceneElement, SlideScene } from "../scene/scene.js";
import { type Grabbed, pinnedIn } from "./grab.js";

/** The look that an element has only from what it leaves, which it must say itself once it stands elsewhere. */
export const keptOnLeaving = ({ look, around }: SceneElement, left: readonly SceneElement[]): Style =>
  Object.fromEntries(
    INHERITED.filter((name) => look[name] === undefined).flatMap((name) => {
      const holder = around.findLast((one) => one.look[name] !== undefined);
      const value = holder?.look[name];
      return holder !== undefined && value !== undefined && left.includes(holder) ? [[name, value]] : [];
    }),
  );

/** The look of an element once it is pinned on the slide itself, as far from where it was as it went. */
export const pinnedOnSlide = (scene: SlideScene, { one, by }: { one: Grabbed; by: Point }): Style => ({
  ...keptOnLeaving(one.element, one.element.around),
  ...pinnedIn(one, standingOn(scene.groundOf({ around: [] }), movedBy(one.area, by))),
});
