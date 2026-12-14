import { type BoardChange, createIds, type ThingOp } from "@agentpages/board";
import type { LiveHandle, State } from "@agentpages/client";
import { type FollowedPage, refusalOf } from "@agentpages/parts";
import { BOARD, type Cancel, MAIN } from "@agentpages/protocol";
import { BoardCopy } from "./copy.js";

export interface LiveBoardPorts {
  state: State;
  random: () => number;
}

const nothing: Cancel = () => {};

/** The live document of a board: what others write to it, and what a person does here, each step as one commit. */
export class LiveBoard {
  readonly #live: LiveHandle;
  readonly #random: () => number;
  readonly #to: FollowedPage<BoardChange>;
  #copy: BoardCopy;
  #hasCopy = false;
  #stop = nothing;

  constructor({ state, random }: LiveBoardPorts, to: FollowedPage<BoardChange>) {
    this.#live = state.live({ collection: BOARD, id: MAIN });
    this.#random = random;
    this.#to = to;
    this.#copy = new BoardCopy({ state: null, random, show: nothing });
  }

  follow(): void {
    this.#stop = this.#live.follow({
      reset: (state) => {
        this.#read(state);
      },
      merge: (update) => {
        this.#copy.merge(update);
      },
      current: this.#to.current,
    });
  }

  get canUndo(): boolean {
    return this.#copy.canUndo;
  }

  get canRedo(): boolean {
    return this.#copy.canRedo;
  }

  /** Makes ids that nothing on the board has or had, each another one. */
  newIds(): () => string {
    return createIds(this.#copy.taken, this.#random);
  }

  /** Does a step and shows it at once. Returns the ids of what it made. Nothing is done while the board is read. */
  do(ops: readonly ThingOp[], ids: readonly string[]): readonly string[] {
    const made = this.#copy.do(ops, ids);
    this.#save();
    return made;
  }

  /** Takes back or does again the last step of the person. Returns what that was done to. */
  turn(way: "undo" | "redo"): readonly string[] {
    const ids = this.#copy.turn(way);
    this.#save();
    return ids;
  }

  /** Takes back the last step for good, as if it never was. */
  unmake(): void {
    this.#copy.unmake();
    this.#save();
  }

  /** Takes the board as it was read. What a person did meanwhile stays in the copy, but not when the board was deleted. */
  #read(state: Uint8Array | null): void {
    if (this.#hasCopy && state !== null) this.#copy.merge(state);
    else {
      this.#hasCopy = true;
      this.#copy = new BoardCopy({ state, random: this.#random, show: this.#to.show });
    }
  }

  #save(): void {
    const update = this.#copy.takeWritten();
    if (update !== undefined) void this.#send(update);
  }

  async #send(update: Uint8Array): Promise<void> {
    const refusal = refusalOf(await this.#live.merge(update));
    if (refusal === undefined) return;
    this.#stop();
    this.#hasCopy = false;
    this.#copy = new BoardCopy({ state: null, random: this.#random, show: nothing });
    this.#to.refused(refusal);
    this.follow();
  }
}
