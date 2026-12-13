import type { Style } from "@agentpages/deck";
import type { Area } from "../../arrange/geometry/area.js";
import type { TurnedArea } from "../../arrange/geometry/turn.js";
import { lengthOf, px } from "../scene/length.js";
import { isPinned, type SceneElement, type SlideScene } from "../scene/scene.js";
import { changeTo, type Grabbed } from "./grab.js";

const SIDES = { left: "width", right: "width", width: "width", top: "height", bottom: "height", height: "height" } as const;

/** How many times as large something becomes along each side. */
type Growth = Pick<Area, "width" | "height">;

const isLength = (value: string | undefined): boolean => value?.endsWith("px") === true;

const grown = (look: Style, growth: Growth): Style =>
  Object.fromEntries((["left", "right", "width", "top", "bottom", "height"] as const).filter((name) => isLength(look[name])).map((name) => [name, px(lengthOf(look[name]) * growth[SIDES[name]])]));

const grownWithin = (scene: SlideScene, { parent, growth }: { parent: SceneElement; growth: Growth }): [string, Style][] => {
  if (parent.one.kind !== "group") return [];
  const pinned = scene.within(parent).map(({ id }) => scene.element(id)).filter(({ look }) => isPinned(look));
  const looks = pinned.map(({ one, look }): [string, Style] => [one.id, grown(look, growth)]);
  return looks.concat(pinned.flatMap((child) => grownWithin(scene, { parent: child, growth })));
};

/** The looks that put an element into another box. What is pinned in a group grows with it. What flows there finds its own place, and what is in % follows by itself. */
export const looksIn = (scene: SlideScene, { one, to }: { one: Grabbed; to: TurnedArea }): [string, Style][] => {
  const { element, area } = one;
  const parent = element.around.at(-1)?.look ?? scene.look;
  return [[element.one.id, changeTo(one, { to, parent })], ...grownWithin(scene, { parent: element, growth: { width: to.width / area.width, height: to.height / area.height } })];
};
