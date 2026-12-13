import type { SlideScene } from "../scene/scene.js";

/** What is selected on a slide, in the order in which it was. Nothing in it stands in anything else in it. */
export class Selection {
  #ids: readonly string[] = [];

  get ids(): readonly string[] {
    return this.#ids;
  }

  clear(): void {
    this.#ids = [];
  }

  /** What the selection stands in, from the outside in. */
  aroundIn(scene: SlideScene): string[] {
    const [first] = this.#ids;
    return first === undefined ? [] : scene.element(first).around.map(({ one }) => one.id);
  }

  /** Selects what is there of some elements. Returns whether that is another selection. */
  set(scene: SlideScene, ids: readonly string[]): boolean {
    const there = ids.filter((id) => scene.has(id));
    const last = this.#ids;
    this.#ids = there.filter((id, at) => !there.some((other, beside) => beside > at && this.#isWithin(scene, [id, other])) && !there.slice(at + 1).includes(id));
    return last.length !== this.#ids.length || last.some((id, at) => id !== this.#ids[at]);
  }

  /** Whether one of two elements stands in the other. */
  #isWithin(scene: SlideScene, [one, other]: [string, string]): boolean {
    const aroundOf = (id: string): string[] => scene.element(id).around.map((holder) => holder.one.id);
    return aroundOf(one).includes(other) || aroundOf(other).includes(one);
  }
}
