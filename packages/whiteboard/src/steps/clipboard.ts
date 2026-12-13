import type { Canvas } from "../canvas/canvas.js";
import { adding } from "../session/outcome.js";
import type { Session } from "../session/session.js";
import type { Commands } from "./commands.js";
import { copiesOf } from "./copies.js";
import { clearOf, clipOf, noteFrom, thingsFromClip } from "./paste.js";

/** The type under which elements of a board are on the clipboard. */
const CLIP_TYPE = "application/x-agentpages-board";

interface ClipboardPorts {
  canvas: Canvas;
  session: Session;
  commands: Commands;
  newIds: () => () => string;
}

/** Copies, cuts and pastes elements by the clipboard of the computer, also from one board to another. */
export class BoardClipboard {
  readonly #ports: ClipboardPorts;

  constructor(ports: ClipboardPorts) {
    this.#ports = ports;
  }

  /** Takes what the browser says of its clipboard. What a person does in a field is for that. */
  take(event: ClipboardEvent): void {
    const { clipboardData: data, target } = event;
    if (data === null || target instanceof HTMLTextAreaElement) return;
    const isTaken = event.type === "paste" ? this.#paste(data) : this.#copy(data);
    if (isTaken) event.preventDefault();
    if (isTaken && event.type === "cut") this.#ports.commands.delete();
  }

  #copy(data: DataTransfer): boolean {
    const { board, selected } = this.#ports.session;
    if (board === undefined || selected.length === 0) return false;
    const { things, words } = clipOf(board, selected);
    data.setData(CLIP_TYPE, things);
    data.setData("text/plain", words);
    return true;
  }

  #paste(data: DataTransfer): boolean {
    const { session, canvas, newIds } = this.#ports;
    const [clip, { board }] = [data.getData(CLIP_TYPE), session];
    const things = clip === "" ? noteFrom(data.getData("text/plain"), canvas.seen) : thingsFromClip(clip, canvas.seen);
    if (board === undefined || things.length === 0) return false;
    session.run([adding(copiesOf(clearOf(board, things), newIds()))], "Pasted");
    return true;
  }
}
