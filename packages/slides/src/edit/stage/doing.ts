import type { ThingOp } from "@agentpages/deck";
import type { HandNow } from "@agentpages/parts";
import type { SlideView } from "../../draw/slide-view.js";
import { type HandAct, type ActNow, NOTHING_DONE } from "../act/act.js";
import { LookPreview } from "../act/preview.js";
import type { SlideScene } from "../scene/scene.js";

/** Begins a drag on a slide as it is. Undefined when nothing of what was held is there. */
export type Begin = (scene: SlideScene) => HandAct | undefined;

/** What a person is doing to a slide: shown as it would be, and written once they let go. */
export class Doing {
  readonly #begin: Begin;
  readonly #preview: LookPreview;
  #act: HandAct;
  #now: HandNow | undefined;
  #shown: ActNow = NOTHING_DONE;

  constructor(begin: Begin, { act, view }: { act: HandAct; view: SlideView }) {
    this.#begin = begin;
    this.#act = act;
    this.#preview = new LookPreview(view);
  }

  get shown(): ActNow {
    return this.#shown;
  }

  move(now: HandNow): void {
    this.#now = now;
    this.#shown = this.#act(now);
    this.#preview.show(this.#shown.looks);
  }

  /** Goes on with a slide that someone changed meanwhile. Returns whether there is something left to go on with. */
  resume(scene: SlideScene): boolean {
    this.#preview.forget();
    const act = this.#begin(scene);
    if (act === undefined) return false;
    this.#act = act;
    if (this.#now !== undefined) this.move(this.#now);
    return true;
  }

  /** Ends it. Returns what it did. */
  drop(): readonly ThingOp[] {
    const ops = this.#shown.ops();
    this.cancel();
    return ops;
  }

  cancel(): void {
    this.#preview.show(new Map());
  }
}
