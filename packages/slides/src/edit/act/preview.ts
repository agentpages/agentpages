import type { SlideView } from "../../draw/slide-view.js";
import type { Lifted } from "./act.js";

/** Shows a look on a slide that nobody wrote yet, and takes it away again. */
export class LookPreview {
  readonly #view: SlideView;
  #shown: (() => void)[] = [];

  constructor(view: SlideView) {
    this.#view = view;
  }

  /** Shows these looks and none that were shown before. */
  show(looks: ReadonlyMap<string, Lifted>): void {
    const last = this.#shown;
    this.#shown = [];
    for (const restore of last) restore();
    for (const [id, look] of looks) {
      const style = this.#view.drawn(id)?.style;
      if (style !== undefined) this.#shown.push(...Object.entries(look).map(([name, value]) => this.#set(style, [name, value])));
    }
    if (last.length > 0 || looks.size > 0) this.#view.settle();
  }

  /** Leaves everything as it is now: the slide was drawn anew, and no longer shows a look of here. */
  forget(): void {
    this.#shown = [];
  }

  #set(style: CSSStyleDeclaration, [name, value]: [string, string]): () => void {
    const was = style.getPropertyValue(name);
    style.setProperty(name, value);
    return () => {
      style.setProperty(name, was);
    };
  }
}
