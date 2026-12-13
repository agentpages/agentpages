import type { BoardChange } from "@agentpages/board";
import type { Timers } from "@agentpages/protocol";
import type { Canvas } from "../canvas/canvas.js";
import type { Scene } from "../draw/scene.js";
import type { LiveBoard } from "../live/live-board.js";

export interface BoardEditorPorts {
  canvas: Canvas;
  scene: Scene;
  live: LiveBoard;
  timers: Timers;
  draw: (change: BoardChange) => void;
}
