import { type Board, type BoardChange, type BoardLine, changeBetween, drafted, lineEnds, type ThingOp } from "@agentpages/board";
import { type HandNow, NO_MARKS, type OverlayMarks, type TurnedArea } from "@agentpages/parts";
import type { BoardPoint } from "@agentpages/protocol";
import { type BeginGesture, type Gesture, NOTHING_DONE, opsOf, type GestureOutcome } from "./outcome.js";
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

const START: HandNow = { at: { x: 0, y: 0 }, by: { x: 0, y: 0 }, shift: false, alt: false };

const nothing = (): void => {};

/** A person at work on a board: what is selected, and what is being done, which is shown on the board before it is written. */
export class Session {
  readonly #ports: SessionPorts;
  #board: Board | undefined;
  /** The board as it is drawn. */
  #shown: Board | undefined;
  #selected: readonly string[] = [];
  #hovered: string | undefined;
  #doing: Doing | undefined;

  constructor(ports: SessionPorts) {
    this.#ports = ports;
  }

  /** The board as it is written. */
  get board(): Board | undefined {
    return this.#board;
  }

  get selected(): readonly string[] {
    return this.#selected;
  }

  /** The groups that the selection stands in, from the outside in. */
  get around(): string[] {
    const [first] = this.#selected;
    return this.#board === undefined || first === undefined ? [] : pathTo(this.#board, first).slice(0, -1);
  }

  /** The line that is selected and nothing else. */
  get #line(): BoardLine | undefined {
    const [id, ...others] = this.#selected;
    const element = id === undefined || others.length > 0 ? undefined : this.#shown?.elements.get(id);
    return element?.kind === "line" ? element : undefined;
  }

  /** Takes the board as it was written, and goes on with what the person does. */
  take(change: BoardChange): void {
    const isAsDrawn = this.#shown === this.#board;
    this.#board = change.board;
    this.#selected = this.#selected.filter((id) => change.board.elements.has(id));
    if (this.#doing !== undefined) this.#resume(this.#doing);
    if (isAsDrawn && this.#doing === undefined) {
      this.#shown = change.board;
      this.#ports.draw(change);
    } else this.#show();
    this.mark();
    this.#ports.changed();
  }

  select(ids: readonly string[]): void {
    this.#selected = ids.filter((id) => this.#board?.elements.has(id) === true);
    if (this.#doing === undefined) this.#saySelection();
    this.mark();
    this.#ports.changed();
  }

  /** Begins something that ends when the person lets go. */
  start(begin: BeginGesture, lost: () => void = nothing): void {
    const gesture = this.#board && begin(this.#board);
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
    const isOther = id !== this.#hovered;
    this.#hovered = id;
    if (isOther) this.mark();
  }

  /** Writes what was done. Returns the ids of what that made, which is selected then. */
  drop(): readonly string[] {
    const outcome = this.#doing?.outcome ?? NOTHING_DONE;
    this.#doing = undefined;
    const made = this.run(opsOf(outcome));
    this.#show();
    this.mark();
    if (outcome.selects !== undefined) this.#saySelection();
    if (outcome.isPlaced === true && this.#board !== undefined) this.#ports.say(placeInWords(this.#board, this.#selected));
    return made;
  }

  cancel(): void {
    this.#doing = undefined;
    this.#show();
    this.mark();
  }

  /** Writes a step at once, and selects what it made. `done` says it to who does not see it. */
  run(ops: readonly ThingOp[], done?: string): readonly string[] {
    if (ops.length === 0) return [];
    const made = this.#ports.write(ops, this.#selected);
    if (made.length > 0) this.select(made);
    this.#ports.changed();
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
    const hover = this.#outlinesOf([this.#hovered ?? ""].filter((id) => !this.#selected.includes(id)));
    if (line !== undefined) return { hover, ends: this.#endsOf(line) };
    const area = this.#areaOf(this.#selected);
    return { hover, grip: area && { area, canTurn: false, isOnlyWidened: this.#isOneText } };
  }

  get #isOneText(): boolean {
    return this.#shown !== undefined && isOneText(drawnOf(this.#shown, this.#selected));
  }

  #saySelection(): void {
    if (this.#board !== undefined) this.#ports.say(selectionInWords(this.#board, this.#selected));
  }

  /** The boxes of elements. A line has none to be seen by. */
  #outlinesOf(ids: readonly string[]): TurnedArea[] {
    return ids.flatMap((id) => (this.#shown?.elements.get(id)?.kind === "line" ? [] : this.#areaOf([id]) ?? []));
  }

  #endsOf(line: BoardLine): readonly BoardPoint[] {
    return (this.#shown && lineEnds(line, this.#shown)) ?? [];
  }

  #areaOf(ids: readonly string[]): TurnedArea | undefined {
    const board = this.#shown;
    const box = board && boxAroundAll(board, drawnOf(board, ids));
    return box && { ...areaOf(box), angle: 0 };
  }

  /** Goes on with what a person does on the board as it is now. */
  #resume(doing: Doing): void {
    const gesture = this.#board && doing.begin(this.#board);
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
    const [board, was] = [this.#board, this.#shown];
    if (board === undefined || was === undefined) return;
    const draft = this.#doing?.outcome ?? NOTHING_DONE;
    const isUnsaved = draft.sets.size > 0 || draft.adds.things.length > 0;
    const next = isUnsaved ? drafted(board, draft) : board;
    if (next === was) return;
    this.#shown = next;
    this.#ports.draw(changeBetween(was, next), isUnsaved);
  }
}
