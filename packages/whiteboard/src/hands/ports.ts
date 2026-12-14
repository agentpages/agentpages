import type { BoardChange } from "@agentpages/board";
import type { Timers } from "@agentpages/protocol";
import type { Canvas } from "../canvas/canvas.js";
import type { Scene } from "../draw/scene.js";
import type { LiveBoard } from "../live/live-board.js";
import type { Session } from "../session/session.js";
import type { CarriedFiles } from "../steps/carried.js";

/** What every hand on a board works with. */
export interface HandsPorts {
  canvas: Canvas;
  scene: Scene;
  session: Session;
  /** Makes ids that nothing on the board has or had, each another one. */
  newIds: () => () => string;
  carried: CarriedFiles;
  /** Tells a person what could not be done. */
  tell: (words: string) => void;
}

export interface BoardEditorPorts extends Pick<HandsPorts, "canvas" | "scene" | "carried" | "tell"> {
  live: LiveBoard;
  timers: Timers;
  draw: (change: BoardChange, isHeld?: boolean) => void;
}
