import { isArrow, Nudge, nudgeOf, type Point } from "@agentpages/parts";
import { moveAct } from "../act/move.js";
import { inOrder } from "../scene/reach.js";
import { isFlowing } from "../scene/scene.js";
import { commandOf, walkOf } from "./keys.js";
import type { StageParts } from "./under.js";

/** What keys do on the stage. */
class StageKeys {
  readonly #parts: StageParts;
  readonly #arrows: Nudge;

  constructor(parts: StageParts) {
    this.#parts = parts;
    this.#arrows = new Nudge({
      begin: () => {
        this.#begin();
      },
      move: (now) => {
        parts.edited.move(now);
      },
      drop: () => {
        parts.edited.drop();
      },
    });
  }

  follow(): void {
    const { box } = this.#parts.stage;
    box.addEventListener("keydown", this.#pressed);
    box.addEventListener("keyup", (event) => {
      if (isArrow(event)) this.#arrows.let();
    });
    box.addEventListener("blur", () => {
      this.#arrows.let();
    });
  }

  readonly #pressed = (event: KeyboardEvent): void => {
    if (event.composedPath()[0] !== this.#parts.stage.box) return;
    const by = nudgeOf(event);
    if (by === undefined) this.#arrows.let();
    if (by === undefined ? this.#does(event) : this.#nudge(by)) event.preventDefault();
  };

  /** Does what a key is for. Returns whether it is for anything. */
  #does(event: KeyboardEvent): boolean {
    const [way, command] = [walkOf(event), commandOf(event)];
    if (way !== undefined) return this.#parts.edited.walk(way);
    if (command !== undefined) this.#parts.edited.run(command);
    return command !== undefined;
  }

  /** Moves what is selected a little, or a step in the flow that it stands in. */
  #nudge(by: Point): boolean {
    const { scene, selected } = this.#parts.edited;
    if (scene === undefined || selected.length === 0) return false;
    const isLoose = !inOrder(scene, selected).every(isFlowing);
    if (isLoose) this.#arrows.push(by);
    else this.#parts.edited.run(by.x + by.y > 0 ? "forward" : "back");
    return true;
  }

  #begin(): void {
    const ids = this.#parts.edited.selected;
    this.#parts.edited.start((scene) => {
      const elements = inOrder(scene, ids).filter((element) => !isFlowing(element));
      return elements.length === 0 ? undefined : moveAct(scene, elements);
    });
  }
}

/** Lets keys change the slide on a stage. */
export const followStageKeys = (ports: StageParts): void => {
  new StageKeys(ports).follow();
};
