import { chordOf, isArrow, type KeyPress, Nudge, nudgeOf } from "@agentpages/parts";
import { ELEMENTS } from "@agentpages/board";
import type { Canvas } from "../canvas/canvas.js";
import type { Scene } from "../draw/scene.js";
import type { Session } from "../session/session.js";
import { moving, sightOf } from "./move.js";
import { type BoardTool, toolOf } from "./tools.js";

export interface KeyPorts {
  session: Session;
  canvas: Canvas;
  scene: Scene;
  take: (tool: BoardTool) => void;
  turn: (way: "undo" | "redo") => void;
  /** Lets a person type in an element. */
  type: (id: string) => void;
}

/** What keys do to a board and to what is selected on it. */
export class BoardKeys {
  readonly #ports: KeyPorts;
  readonly #arrows: Nudge;
  readonly #does: Readonly<Record<string, () => void>>;

  constructor(ports: KeyPorts) {
    this.#ports = ports;
    const { session } = ports;
    this.#arrows = new Nudge({
      begin: () => {
        session.start(moving({ ids: session.selected, sight: sightOf(ports) }));
      },
      move: (now) => {
        session.move(now);
      },
      drop: () => {
        session.drop();
      },
    });
    this.#does = this.#named();
  }

  /** Does what a key is for. Returns whether it is for anything. */
  press(event: KeyPress): boolean {
    const by = this.#ports.session.selected.length === 0 ? undefined : nudgeOf(event);
    if (by !== undefined) {
      this.#arrows.push(by);
      return true;
    }
    this.#arrows.let();
    const chord = chordOf(event);
    const [does, tool] = [this.#does[chord], toolOf(chord)];
    if (tool !== undefined) this.#ports.take(tool);
    does?.();
    return does !== undefined || tool !== undefined;
  }

  release(event: KeyPress): void {
    if (isArrow(event)) this.#arrows.let();
  }

  #named(): Record<string, () => void> {
    const { turn, session, type } = this.#ports;
    const [remove, redo] = [(): void => { this.#delete(); }, (): void => { turn("redo"); }];
    return {
      Delete: remove,
      Backspace: remove,
      Escape: () => { this.#leave(); },
      Enter: () => { session.selected.slice(0, 1).forEach((id) => { type(id); }); },
      "Mod+a": () => { session.select(session.board?.childrenOf(null) ?? []); },
      "Mod+z": () => { turn("undo"); },
      "Mod+Shift+z": redo,
      "Mod+y": redo,
    };
  }

  #delete(): void {
    const { session } = this.#ports;
    const ids = [...session.selected];
    if (ids.length > 0) session.run([{ op: "delete", root: ELEMENTS, ids, force: true }]);
  }

  /** Goes a step out: out of the group, then to nothing. */
  #leave(): void {
    const { session, take } = this.#ports;
    take("select");
    session.select(session.around.slice(-1));
  }
}
