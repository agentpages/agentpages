import { lookOfElement, lookOfSlide, type SlideElement, type Style } from "@agentpages/deck";
import { type Area, aroundAll, middleOf } from "../../arrange/geometry/area.js";
import { areaAt, levelArea, type TurnedArea } from "../../arrange/geometry/turn.js";
import type { Canvas, SlideSource, SlideView } from "../../draw/slide-view.js";
import type { SlideLayout } from "../../draw/source.js";
import type { Ground } from "./ground.js";
import { lengthOf } from "./length.js";

/** An element, and where it stands among the others. */
export interface SceneElement {
  one: SlideElement;
  look: Style;
  /** What it stands in, from the outside in. */
  around: readonly SceneElement[];
  /** How far all that it stands in is turned. */
  angleAround: number;
}

const NO_AREA: Area = { left: 0, top: 0, width: 0, height: 0 };

const TURN = /^rotate\((?<angle>.+)deg\)$/u;

const angleOf = ({ transform = "none" }: Style): number => Number(TURN.exec(transform)?.groups?.angle ?? 0);

export const isPinned = ({ position }: Style): boolean => position === "absolute";

const isSet = (value: string | undefined): boolean => value !== undefined && value !== "none";

/** Whether an element takes its place after what stands before it. A line is drawn over all that. */
export const isFlowing = ({ one, look }: SceneElement): boolean => one.kind !== "line" && !isPinned(look);

/** Whether what is pinned in an element counts its place from there. */
const isGround = ({ one, look }: SceneElement): boolean => one.kind !== "shape" || isPinned(look) || isSet(look.transform) || isSet(look.filter);

const sizeOf = (element: Element): Pick<Area, "width" | "height"> => {
  const { width, height } = getComputedStyle(element);
  return { width: lengthOf(width), height: lengthOf(height) };
};

/** A slide that a person changes, and what shows it. */
export interface SceneSource extends Pick<SlideSource, "slide" | "theme" | "contents"> {
  id: string;
  canvas: Canvas;
  view: SlideView;
}

/** The slide on the stage: what is on it, and where the browser has put that. */
export class SlideScene {
  readonly source: SceneSource;
  /** All of the look of the slide. */
  readonly look: Style;
  readonly #elements = new Map<string, SceneElement>();

  constructor(source: SceneSource) {
    this.source = source;
    this.look = lookOfSlide(source.theme, source.slide);
    this.#enter(source.slide.elements, []);
  }

  has(id: string): boolean {
    return this.#elements.has(id);
  }

  element(id: string): SceneElement {
    const found = this.#elements.get(id);
    if (found === undefined) throw new Error(`The slide has no ${id}.`);
    return found;
  }

  /** What stands in an element, or in none, in order. */
  within(parent?: SceneElement): readonly SlideElement[] {
    return parent?.one.children ?? this.source.slide.elements;
  }

  /** The ids of an element and of all that it holds. */
  allWithin(one: SlideElement): string[] {
    return [one.id, ...one.children.flatMap((child) => this.allWithin(child))];
  }

  /** The ids of all that is on the slide. */
  get ids(): Iterable<string> {
    return this.#elements.keys();
  }

  lines(): SlideElement[] {
    return [...this.#elements.values()].flatMap(({ one }) => (one.kind === "line" ? [one] : []));
  }

  get canvas(): Area {
    return { ...NO_AREA, ...this.source.canvas };
  }

  /** What the padding of the slide leaves of it. */
  get inner(): Area {
    const { width, height } = this.source.canvas;
    const [left, top] = [lengthOf(this.look["padding-left"]), lengthOf(this.look["padding-top"])];
    return { left, top, width: width - left - lengthOf(this.look["padding-right"]), height: height - top - lengthOf(this.look["padding-bottom"]) };
  }

  layout(): SlideLayout {
    return this.source.view.layout();
  }

  /** Whether a group has no size of its own, as when all that it holds is pinned. */
  isHollow(id: string): boolean {
    const { one } = this.element(id);
    const { width, height } = this.boxOf(id);
    return one.kind === "group" && one.children.length > 0 && Math.min(width, height) < 1;
  }

  /** Where an element shows. A group without a size is as large as what it holds. */
  areaOf(id: string): TurnedArea {
    if (!this.isHollow(id)) return this.boxOf(id);
    return { ...aroundAll(this.element(id).one.children.map((child) => levelArea(this.areaOf(child.id)))), angle: 0 };
  }

  /** The box of an element as the browser has laid it out. A line has that of its drawing. */
  boxOf(id: string): TurnedArea {
    const { one, look, angleAround } = this.element(id);
    const drawn = this.source.view.drawn(id);
    const shown = one.kind === "line" ? drawn?.querySelector("g") : drawn;
    if (shown === null || shown === undefined) return { ...NO_AREA, angle: 0 };
    const [level, angle] = [this.layout().areaOf(shown), one.kind === "line" ? 0 : angleAround + angleOf({ ...look, ...(shown.style.transform !== "" && { transform: shown.style.transform }) })];
    return angle === 0 ? { ...level, angle } : { ...areaAt(middleOf(level), sizeOf(shown)), angle };
  }

  /** What the place of an element counts from once it is pinned where it stands. */
  groundOf({ around }: Pick<SceneElement, "around">): Ground {
    const ground = around.findLast(isGround);
    const drawn = ground && this.source.view.drawn(ground.one.id);
    if (ground === undefined || drawn === undefined) return { area: { ...this.canvas, angle: 0 }, border: this.layout().border };
    return { area: this.boxOf(ground.one.id), border: { x: drawn.clientLeft, y: drawn.clientTop } };
  }

  /** Whether an element fills the slide, so that it is what the others are on. */
  isBackdrop(id: string): boolean {
    const { left, top, width, height } = this.boxOf(id);
    const { canvas } = this;
    return left <= 1 && top <= 1 && left + width >= canvas.width - 1 && top + height >= canvas.height - 1;
  }

  #enter(elements: readonly SlideElement[], around: readonly SceneElement[]): void {
    const angleAround = around.reduce((sum, { look }) => sum + angleOf(look), 0);
    for (const one of elements) {
      const entered = { one, look: lookOfElement(this.source.theme, one), around, angleAround };
      this.#elements.set(one.id, entered);
      this.#enter(one.children, [...around, entered]);
    }
  }
}
