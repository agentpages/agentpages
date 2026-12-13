import type { BoardChange } from "@agentpages/board";
import type { Files } from "@agentpages/client";
import { createPictures, make } from "@agentpages/parts";
import { Canvas } from "../canvas/canvas.js";
import { type BoardAct, actOf } from "../canvas/keys.js";
import { Scene } from "../draw/scene.js";
import { BoardEditor } from "../hands/editor.js";
import type { BoardEditorPorts } from "../hands/ports.js";
import { Controls } from "./controls.js";
import { Reading } from "./reading.js";

interface BoardViewPorts extends Pick<BoardEditorPorts, "timers"> {
  files: Files | undefined;
}

/** A button that has the focus is pressed by these. */
const PRESSES = new Set([" ", "Enter"]);

const isForButton = ({ key, target }: KeyboardEvent): boolean => PRESSES.has(key) && target instanceof HTMLButtonElement;

/** A board as a person has it: the canvas, the buttons over it, the board in words, and what they change it by. */
export class BoardView {
  readonly element: HTMLElement;
  readonly #scene: Scene;
  readonly #canvas: Canvas;
  readonly #reading = new Reading();
  readonly #note = make("p", { attributes: { class: "note", hidden: "" } });
  #editor: BoardEditor | undefined;

  constructor({ files, timers }: BoardViewPorts) {
    const controls = new Controls((act) => {
      this.#act(act);
    });
    this.#scene = new Scene(createPictures(files));
    this.#canvas = new Canvas({
      world: this.#scene,
      timers,
      looked: (camera) => {
        controls.show(camera.scale);
        this.#editor?.look(camera);
      },
      holds: () => this.#editor?.holds ?? true,
      took: () => {
        this.#editor?.cancel();
      },
    });
    this.element = make("main", { attributes: { class: "board", "aria-label": "Whiteboard" }, children: [this.#canvas.element, this.#reading.element, this.#note, controls.element] });
    this.#canvas.element.addEventListener("dblclick", (event) => {
      if (this.#editor === undefined) this.#lookAt(this.#canvas.pointerAt(event).element);
    });
    this.#followKeys();
    this.#invite("Ask your agent to draw something.");
  }

  /** Lets a person change the board. */
  edit(ports: Pick<BoardEditorPorts, "live" | "timers">): void {
    this.#editor = new BoardEditor({ ...ports, canvas: this.#canvas, scene: this.#scene, draw: this.#draw });
    this.element.append(this.#editor.bar.element);
    this.#invite("Pick a tool below, or ask your agent to draw something.");
  }

  stopEditing(): void {
    this.#editor?.stop();
    this.#editor = undefined;
  }

  show(change: BoardChange): void {
    if (this.#editor === undefined) this.#draw(change);
    else this.#editor.take(change);
  }

  readonly #draw = (change: BoardChange, isHeld?: boolean): void => {
    this.#scene.draw(change, isHeld);
    this.#canvas.changed();
    this.#reading.show(change);
    this.#note.hidden = change.board.elements.size > 0;
  };

  #invite(to: string): void {
    this.#note.textContent = `Nothing on this board yet. ${to}`;
  }

  #followKeys(): void {
    document.addEventListener("keydown", (event) => {
      if (!isForButton(event) && this.#pressed(event)) event.preventDefault();
    });
    for (const type of ["copy", "cut", "paste"] as const) {
      document.addEventListener(type, (event) => {
        this.#editor?.clip(event);
      });
    }
    document.addEventListener("keyup", (event) => {
      this.#editor?.release(event);
    });
  }

  /** Does what a key is for. Returns whether it is for anything. */
  #pressed(event: KeyboardEvent): boolean {
    if (this.#editor?.press(event) === true) return true;
    const act = actOf(event);
    if (act !== undefined) this.#act(act);
    return act !== undefined;
  }

  #act(act: BoardAct): void {
    if (act === "whole") this.#canvas.fit();
    else if (typeof act === "string") this.#canvas.zoomTo(act);
    else this.#canvas.step(act);
  }

  /** Shows one element as large as it can be read, or the whole board again. */
  #lookAt(id: string | undefined): void {
    const box = id === undefined ? undefined : this.#scene.boxOf(id);
    if (box === undefined) this.#canvas.fit();
    else this.#canvas.lookAt(box);
  }
}
