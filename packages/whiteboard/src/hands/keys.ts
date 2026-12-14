import { chordOf, isArrow, type KeyPress, Nudge, nudgeOf } from "@agentpages/parts";
import { BoardClipboard } from "../steps/clipboard.js";
import { Commands } from "../steps/commands.js";
import { moving, sightOf } from "./move.js";
import type { HandsPorts } from "./ports.js";
import { type BoardTool, toolOf } from "./tools.js";

export interface KeyPorts extends HandsPorts {
  take: (tool: BoardTool) => void;
  turn: (way: "undo" | "redo") => void;
  /** Lets a person type in an element. */
  type: (id: string) => void;
}

/** What keys do to a board and to what is selected on it. */
export class BoardKeys {
  readonly #ports: KeyPorts;
  readonly #arrows: Nudge;
  readonly #commands: Commands;
  readonly #clipboard: BoardClipboard;
  readonly #does: Readonly<Record<string, () => void>>;

  constructor(ports: KeyPorts) {
    this.#ports = ports;
    const { session } = ports;
    this.#commands = new Commands(ports);
    this.#clipboard = new BoardClipboard({ ...ports, commands: this.#commands });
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

  /** Takes what the browser says of its clipboard. */
  clip(event: ClipboardEvent): void {
    this.#clipboard.take(event);
  }

  /** Deletes one element. */
  remove(id: string): void {
    this.#ports.session.select([id]);
    this.#commands.delete();
  }

  #named(): Record<string, () => void> {
    const { turn, session, type } = this.#ports;
    const commands = this.#commands;
    const redo = (): void => { turn("redo"); };
    return {
      Delete: commands.delete,
      Backspace: commands.delete,
      Escape: () => { this.#leave(); },
      Enter: () => { session.selected.slice(0, 1).forEach((id) => { type(id); }); },
      "Mod+a": () => { session.select(session.board.childrenOf(null)); },
      "Mod+z": () => { turn("undo"); },
      "Mod+Shift+z": redo,
      "Mod+y": redo,
      "Mod+d": commands.duplicate,
      "Mod+g": commands.group,
      "Mod+Shift+g": commands.ungroup,
      "Mod+BracketRight": () => { commands.order("forward"); },
      "Mod+BracketLeft": () => { commands.order("back"); },
      "Mod+Shift+BracketRight": () => { commands.order("front"); },
      "Mod+Shift+BracketLeft": () => { commands.order("rear"); },
    };
  }

  /** Goes a step out: out of the group, then to nothing. */
  #leave(): void {
    const { session, take } = this.#ports;
    take("select");
    session.select(session.around.slice(-1));
  }
}
