import { applied, type EditBasis, type Present, standingAt, type ThingOp } from "@agentpages/things";
import { type BoardScene, sceneAfter, sceneOf } from "../document/scene.js";

/** Properties of an element to write. */
export interface PropertySet {
  op: "set";
  root: string;
  id: string;
  set: Record<string, unknown>;
}

/** A board as the ops of an edit leave it so far. What only writes properties changes no tree, so the last one is used again. */
export class BoardSketch {
  /** What is to be done to the things of the board. */
  readonly ops: ThingOp[] = [];
  readonly #basis: EditBasis;
  readonly #written = new Map<string, Present>();
  #base: BoardScene;
  #scene: BoardScene;
  #sets: PropertySet[] = [];

  constructor(basis: EditBasis) {
    this.#basis = { ...basis };
    this.#base = sceneOf(basis.entries);
    this.#scene = this.#base;
  }

  get scene(): BoardScene {
    return this.#scene;
  }

  get random(): EditBasis["random"] {
    return this.#basis.random;
  }

  write(sets: readonly PropertySet[]): void {
    if (sets.length === 0) return;
    for (const { id, set } of sets) {
      const thing = this.#written.get(id) ?? standingAt(this.#base.tree, id).thing;
      this.#written.set(id, { ...thing, properties: new Map([...thing.properties, ...Object.entries(set)]) });
    }
    this.#sets.push(...sets);
    this.ops.push(...sets);
    this.#scene = sceneAfter(this.#base, this.#written);
  }

  /** Does what changes which things there are, or where they stand. */
  change(op: ThingOp): void {
    this.#basis.entries = applied(this.#basis, [...this.#sets, op]);
    this.#sets = [];
    this.#written.clear();
    this.ops.push(op);
    this.#base = sceneOf(this.#basis.entries);
    this.#scene = this.#base;
  }
}
