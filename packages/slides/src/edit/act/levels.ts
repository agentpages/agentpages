import { type Area, aroundAll, levelArea, Levels } from "@agentpages/parts";
import type { SceneElement, SlideScene } from "../scene/scene.js";

/** What elements can be level with: the slide, its margins, what they stand in, and what stands beside them. */
export const levelsOf = (scene: SlideScene, moving: readonly SceneElement[]): Levels => {
  const ids = new Set(moving.map(({ one }) => one.id));
  const parent = moving[0]?.around.at(-1);
  const beside = scene.within(parent).filter(({ id, kind }) => !ids.has(id) && kind !== "line");
  const near = [...(parent === undefined ? [] : [parent.one]), ...beside];
  return new Levels([scene.canvas, scene.inner, ...near.map(({ id }) => levelArea(scene.areaOf(id)))], scene.layout().scale);
};

/** The level box around some elements. */
export const aroundElements = (scene: SlideScene, elements: readonly SceneElement[]): Area => aroundAll(elements.map(({ one }) => levelArea(scene.areaOf(one.id))));
