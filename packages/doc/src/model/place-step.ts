import { Fragment, type Node } from "prosemirror-model";
import { type Mappable, Step, StepResult } from "prosemirror-transform";

/** New values of some attributes of the block at a position. */
export interface Placing {
  pos: number;
  attrs: Record<string, unknown>;
}

/**
 * Sets attributes of any number of blocks, in one step. It moves no position: a replace step
 * would move a cursor inside the blocks it replaces, and an attribute step for each block copies the document each time.
 */
export class PlaceStep extends Step {
  readonly placings: readonly Placing[];

  constructor(placings: readonly Placing[]) {
    super();
    this.placings = placings;
  }

  apply(doc: Node): StepResult {
    const waiting = this.attrsByPos();
    const blocks: Node[] = [];
    doc.forEach((node, pos) => {
      const attrs = waiting.get(pos);
      waiting.delete(pos);
      blocks.push(attrs === undefined ? node : node.type.create({ ...node.attrs, ...attrs }, node.content));
    });
    return waiting.size > 0 ? StepResult.fail("No block at a position of the step") : StepResult.ok(doc.copy(Fragment.from(blocks)));
  }

  invert(doc: Node): PlaceStep {
    const set = this.attrsByPos();
    const was: Placing[] = [];
    doc.forEach((node, pos) => {
      const attrs = set.get(pos);
      if (attrs !== undefined) was.push({ pos, attrs: Object.fromEntries(Object.keys(attrs).map((name) => [name, node.attrs[name]])) });
    });
    return new PlaceStep(was);
  }

  map(mapping: Mappable): PlaceStep | null {
    const placings = this.placings.flatMap(({ pos, attrs }) => {
      const mapped = mapping.mapResult(pos, 1);
      return mapped.deletedAfter ? [] : [{ pos: mapped.pos, attrs }];
    });
    return placings.length === 0 ? null : new PlaceStep(placings);
  }

  toJSON(): unknown {
    return { stepType: "place", placings: this.placings };
  }

  private attrsByPos(): Map<number, Placing["attrs"]> {
    return new Map(this.placings.map(({ pos, attrs }) => [pos, attrs]));
  }
}
