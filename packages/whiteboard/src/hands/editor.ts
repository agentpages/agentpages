import type { BoardChange } from "@agentpages/board";
import { type KeyPress, make } from "@agentpages/parts";
import type { Camera } from "../canvas/camera.js";
import { Session } from "../session/session.js";
import { Typing } from "../words/typing.js";
import { BoardKeys } from "./keys.js";
import { BoardMarks } from "./marks.js";
import { BoardPointer } from "./pointer.js";
import type { BoardEditorPorts } from "./ports.js";
import { ToolBar } from "./tool-bar.js";

/** What a person changes a board by: the pointer, the keys, the tools and the field for words. */
export class BoardEditor {
  /** What is shown over the board. */
  readonly bar: ToolBar;
  readonly #live: BoardEditorPorts["live"];
  readonly #marks: BoardMarks;
  readonly #session: Session;
  readonly #typing: Typing;
  readonly #pointer: BoardPointer;
  readonly #keys: BoardKeys;

  constructor({ canvas, scene, live, timers, draw, carried, tell }: BoardEditorPorts) {
    this.#live = live;
    const spoken = make("p", { attributes: { class: "spoken", "aria-live": "polite" } });
    this.#session = new Session({
      draw,
      mark: (marks) => { this.#marks.show(marks); },
      write: (ops, ids) => {
        canvas.stay();
        return live.do(ops, ids);
      },
      say: (words) => { spoken.textContent = words; },
      changed: () => { this.bar.changed(); },
    });
    this.#typing = new Typing({
      camera: () => canvas.camera,
      session: this.#session,
      timers,
      hideWords: (id) => { scene.hideWords(id); },
      unmake: () => { live.unmake(); },
      remove: (id) => { this.#keys.remove(id); },
    });
    const hands = { canvas, scene, carried, tell, session: this.#session, type: this.#type, newIds: () => live.newIds() };
    this.#pointer = new BoardPointer({ ...hands, tool: () => this.bar.tool, heightOf: (text) => this.#typing.measure.heightOf(text), made: this.#made, drawn: () => { this.bar.take("select"); } });
    this.#marks = new BoardMarks({ canvas, gripped: this.#pointer.grip, pulled: this.#pointer.pull });
    this.bar = new ToolBar({ on: canvas.element, live, turn: this.#turn });
    this.#keys = new BoardKeys({ ...hands, take: this.bar.take, turn: this.#turn });
    canvas.element.append(this.#typing.field.element, this.#typing.measure.element, spoken);
    canvas.element.addEventListener("pointerdown", () => {
      canvas.stay();
      this.#typing.leave();
    });
    this.#pointer.follow();
  }

  /** Whether the pointer moves the board itself. */
  get holds(): boolean {
    return this.bar.tool === "hand";
  }

  take(change: BoardChange): void {
    this.#session.take(change);
  }

  look(camera: Camera): void {
    this.#typing.look(camera);
    this.#marks.show();
  }

  /** Gives up what the pointer does, as two fingers take hold of the board. */
  cancel(): void {
    this.#pointer.cancel();
  }

  /** Takes a key. Returns whether it is for anything. */
  press(event: KeyPress): boolean {
    if (event.key !== " ") return this.#keys.press(event);
    this.bar.holdSpace(true);
    return true;
  }

  /** Takes what the browser says of its clipboard. */
  clip(event: ClipboardEvent): void {
    this.#keys.clip(event);
  }

  release(event: KeyPress): void {
    this.#keys.release(event);
    if (event.key === " ") this.bar.holdSpace(false);
  }

  /** Lets the person change nothing more. */
  stop(): void {
    this.cancel();
    this.#typing.leave();
    this.#session.select(this.#session.selected.slice(this.#session.selected.length));
    this.bar.take("hand");
    this.bar.element.remove();
  }

  readonly #turn = (way: "undo" | "redo"): void => {
    this.#session.select(this.#live.turn(way));
  };

  readonly #type = (id: string): void => {
    this.#typing.open(id);
  };

  /** After something was made the pointer selects again, and what holds words waits for them. */
  readonly #made = (ids: readonly string[]): void => {
    this.bar.take("select");
    for (const id of ids) this.#typing.open(id, true);
  };
}
