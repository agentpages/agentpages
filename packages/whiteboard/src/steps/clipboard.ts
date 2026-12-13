import type { NewThing } from "@agentpages/board";
import type { HandsPorts } from "../hands/ports.js";
import { adding } from "../session/outcome.js";
import type { Commands } from "./commands.js";
import { copiesOf } from "./copies.js";
import { clearOf, clipOf, noteFrom, thingsFromClip } from "./paste.js";

/** The type under which elements of a board are on the clipboard. */
const CLIP_TYPE = "application/x-agentpages-board";

/** The type of the files that those elements show. */
const FILES_TYPE = "application/x-agentpages-board-files";

type ClipboardPorts = HandsPorts & { commands: Commands };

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
    data.setData(CLIP_TYPE, JSON.stringify(things));
    data.setData(FILES_TYPE, this.#ports.carried.clipOf(things));
    data.setData("text/plain", words);
    return true;
  }

  #paste(data: DataTransfer): boolean {
    const { canvas, carried } = this.#ports;
    const [clip, files] = [data.getData(CLIP_TYPE), data.getData(FILES_TYPE)];
    const things = clip === "" ? noteFrom(data.getData("text/plain"), canvas.seen) : thingsFromClip(clip, canvas.seen);
    if (things.length === 0) return false;
    if (carried.areHere(things, files)) this.#put(things);
    else void this.#bring(things, files);
    return true;
  }

  /** Puts things from another page on this one once their files are here. */
  async #bring(things: readonly NewThing[], files: string): Promise<void> {
    const { carried, tell } = this.#ports;
    const { things: brought, lacking } = await carried.bring(things, files);
    this.#put(brought);
    if (lacking > 0) tell(lacking === 1 ? "A picture could not be copied here." : `${String(lacking)} pictures could not be copied here.`);
  }

  #put(things: readonly NewThing[]): void {
    const { session, newIds } = this.#ports;
    if (session.board !== undefined) session.run([adding(copiesOf(clearOf(session.board, things), newIds()))], "Pasted");
  }
}
