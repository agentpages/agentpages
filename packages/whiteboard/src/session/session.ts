import { type Board, type BoardChange, type BoardLine, changeBetween, drafted, lineEnds, readBoard, type ThingOp } from "@agentpages/board";
import { type HandNow, NO_MARKS, type OverlayMarks, type TurnedArea } from "@agentpages/parts";
import type { BoardPoint } from "@agentpages/protocol";
import * as Y from "yjs";
import { type BeginGesture, type Gesture, NOTHING_DONE, opsOf, START, type GestureOutcome } from "./outcome.js";
import { placeInWords, selectionInWords } from "./say.js";
import { areaOf, boxAroundAll, drawnOf, isOneText, pathTo } from "./places.js";

/** What is shown over a board. */
export interface BoardMarking extends OverlayMarks {
  /** Where the line that is selected begins and ends. */
  ends: readonly BoardPoint[];
}

export interface SessionPorts {
  /** Draws what changed. It `isHeld` while that is not written, as it changes again soon. */
  draw: (change: BoardChange, isHeld?: boolean) => void;
  mark: (marks: BoardMarking) => void;
  /** Writes a step that was done to some elements, and shows the board after it. Returns the ids of what it made. */
  write: (ops: readonly ThingOp[], ids: readonly string[]) => readonly string[];
  /** Tells who does not see the board what was done. */
  say: (words: string) => void;
  /** Called when something else is selected, or the board is another. */
  changed: () => void;
}

/** What a person is doing. */
interface Doing {
  begin: BeginGesture;
  gesture: Gesture;
  now: HandNow;
  outcome: GestureOutcome;
  /** Called when what they had hold of is gone. */
  lost: () => void;
}

const EMPTY: Board = readBoard(new Y.Doc());

const nothing = (): void => {};

/** A person at work on a board: what is selected, and what is being done, which is shown on the board before it is written. */
export class Session {
  readonly #ports: SessionPorts;
  #board: Board = EMPTY;
  /** The board as it is drawn. */
  #shown: Board = EMPTY;
  #selected: readonly string[] = Array.of();
  #hovered: string | undefined;
  #doing: Doing | undefined;

  constructor(ports: SessionPorts) {
    this.#ports = ports;
  }

  /** The board as it is written. */
  get board(): Board {
    return this.#board;
  }

  get selected(): readonly string[] {
    return this.#selected;
  }

  /** The groups that the selection stands in, from the outside in. */
  get around(): string[] {
    for (const id of this.#selected) return pathTo(this.#board, id).slice(0, -1);
    return Array.of();
  }

  /** The line that is selected and nothing else. */
  get #line(): BoardLine | undefined {
    if (this.#selected.length !== 1) return undefined;
    const [element] = drawnOf(this.#shown, this.#selected);
    return element?.kind === "line" ? element : undefined;
  }

  /** Takes the board as it was written, and goes on with what the person does. */
  take(change: BoardChange): void {
    this.#board = change.board;
    this.#selected = this.#selected.filter((id) => change.board.elements.has(id));
    if (this.#doing !== undefined) this.#resume(this.#doing);
    this.#show();
    this.mark();
    this.#ports.changed();
  }

  select(ids: readonly string[]): void {
    this.#selected = ids.filter((id) => this.#board.elements.has(id));
    if (this.#doing === undefined) this.#saySelection();
    this.mark();
    this.#ports.changed();
  }

  /** Begins something that ends when the person lets go. */
  start(begin: BeginGesture, lost: () => void = nothing): void {
    const gesture = begin(this.#board);
    if (gesture !== undefined) this.#doing = { begin, gesture, now: START, outcome: NOTHING_DONE, lost };
  }

  move(now: HandNow = START): void {
    if (this.#doing === undefined) return;
    this.#doing.now = now;
    this.#doing.outcome = this.#doing.gesture(now);
    const { selects } = this.#doing.outcome;
    this.#show();
    if (selects === undefined) this.mark();
    else this.select(selects);
  }

  /** Outlines what a click would select. */
  hover(id?: string): void {
    this.#hovered = id;
    this.mark();
  }

  /** Writes what was done. Returns the ids of what that made, which is selected then. */
  drop(): readonly string[] {
    const outcome = this.#doing?.outcome ?? NOTHING_DONE;
    this.#doing = undefined;
    const made = this.run(opsOf(outcome));
    this.mark();
    if (outcome.selects !== undefined) this.#saySelection();
    const box = outcome.isPlaced === true ? boxAroundAll(this.#board, drawnOf(this.#board, this.#selected)) : undefined;
    if (box !== undefined) this.#ports.say(placeInWords(box));
    return made;
  }

  cancel(): void {
    this.#doing = undefined;
    this.#show();
    this.mark();
  }

  /** Writes a step at once, and selects what it made. `done` says it to who does not see it. */
  run(ops: readonly ThingOp[], done?: string): readonly string[] {
    if (ops.length === 0) return Array.of();
    const made = this.#ports.write(ops, this.#selected);
    if (made.length > 0) this.select(made);
    if (done !== undefined) this.#ports.say(done);
    return made;
  }

  /** Shows over the board what is selected and what is being done. */
  mark(): void {
    const outlines = this.#outlinesOf(this.#selected);
    const marks = this.#doing === undefined ? this.#marksAtRest() : this.#doing.outcome.marks;
    this.#ports.mark({ ...NO_MARKS, ends: [], outlines, ...marks });
  }

  /** The handles of what is selected, and what a click would select. */
  #marksAtRest(): Partial<BoardMarking> {
    const line = this.#line;
    const hover = this.#outlinesOf([...this.#shown.elements.keys()].filter((id) => id === this.#hovered && !this.#selected.includes(id)));
    const ends = line && lineEnds(line, this.#shown);
    if (ends !== undefined) return { hover, ends };
    const area = this.#areaOf(this.#selected);
    return { hover, grip: area && { area, canTurn: false, isOnlyWidened: isOneText(drawnOf(this.#shown, this.#selected)) } };
  }

  #saySelection(): void {
    this.#ports.say(selectionInWords(this.#board, this.#selected));
  }

  /** The boxes of elements. A line has none to be seen by. */
  #outlinesOf(ids: readonly string[]): TurnedArea[] {
    return ids.flatMap((id) => {
      const box = boxAroundAll(this.#shown, drawnOf(this.#shown, [id]).filter(({ kind }) => kind !== "line"));
      return box === undefined ? Array.of() : [{ ...areaOf(box), angle: 0 }];
    });
  }

  #areaOf(ids: readonly string[]): TurnedArea | undefined {
    const box = boxAroundAll(this.#shown, drawnOf(this.#shown, ids));
    return box && { ...areaOf(box), angle: 0 };
  }

  /** Goes on with what a person does on the board as it is now. */
  #resume(doing: Doing): void {
    const gesture = doing.begin(this.#board);
    if (gesture === undefined) {
      this.#doing = undefined;
      doing.lost();
      this.#ports.say("Someone deleted what you had hold of");
      return;
    }
    doing.gesture = gesture;
    doing.outcome = gesture(doing.now);
  }

  /** Draws the board with what is being done to it. */
  #show(): void {
    const draft = this.#doing?.outcome ?? NOTHING_DONE;
    const isUnsaved = draft.sets.size > 0 || draft.adds.things.length > 0;
    const next = isUnsaved ? drafted(this.#board, draft) : this.#board;
    const was = this.#shown;
    this.#shown = next;
    this.#ports.draw(changeBetween(was, next), isUnsaved);
  }
}
