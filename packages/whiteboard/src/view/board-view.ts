import type { BoardChange } from "@agentpages/board";
import type { Files, State } from "@agentpages/client";
import { createPictures, make, Status } from "@agentpages/parts";
import type { Timers } from "@agentpages/protocol";
import { Canvas } from "../canvas/canvas.js";
import { type BoardAct, actOf } from "../canvas/keys.js";
import { Scene } from "../draw/scene.js";
import { followLiveBoard } from "../live/follow.js";
import { Controls } from "./controls.js";
import { Reading } from "./reading.js";

interface BoardViewPorts {
  state: State;
  files: Files | undefined;
  timers: Timers;
}

/** A board as a person reads it: the canvas, the buttons over it, and the board in words. */
class BoardView {
  readonly element: HTMLElement;
  readonly #scene: Scene;
  readonly #canvas: Canvas;
  readonly #reading = new Reading();
  readonly #note = make("p", { attributes: { class: "note", hidden: "" }, children: ["Nothing on this board yet. Ask your agent to draw something."] });

  constructor({ files, timers }: BoardViewPorts) {
    const does = (act: BoardAct): void => {
      this.#act(act);
    };
    const controls = new Controls(does);
    this.#scene = new Scene(createPictures(files));
    this.#canvas = new Canvas({ world: this.#scene, timers, scaled: (scale) => { controls.show(scale); } });
    this.element = make("main", { attributes: { class: "board", "aria-label": "Whiteboard" }, children: [this.#canvas.element, this.#reading.element, this.#note, controls.element] });
    this.#canvas.element.addEventListener("dblclick", (event) => {
      this.#lookAt(this.#canvas.pointerAt(event).element);
    });
    document.addEventListener("keydown", (event) => {
      const act = actOf(event);
      if (act === undefined) return;
      event.preventDefault();
      does(act);
    });
  }

  show(change: BoardChange): void {
    this.#scene.draw(change);
    this.#canvas.changed();
    this.#reading.show(change);
    this.#note.hidden = change.board.elements.size > 0;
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

/** Shows a board in an element, as it is and as it changes. */
export const mountBoardView = (parent: Element, ports: BoardViewPorts): void => {
  const status = new Status(ports.timers);
  const view = new BoardView(ports);
  parent.append(view.element, status.element);
  followLiveBoard(ports.state, {
    show: (change) => {
      status.loaded();
      view.show(change);
    },
    current: (isCurrent) => {
      status.current(isCurrent);
    },
  });
};
