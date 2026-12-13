import { chordOf, type KeyPress } from "@agentpages/parts";

/** What a key does to the view: moves it by a share of its size, or shows the board at another size. */
export type BoardAct = readonly [across: number, down: number] | "in" | "out" | "actual" | "whole";

const STEP = 0.1;

const FAR = 0.5;

const ACTS: Readonly<Record<string, BoardAct>> = {
  ArrowLeft: [-STEP, 0],
  ArrowRight: [STEP, 0],
  ArrowUp: [0, -STEP],
  ArrowDown: [0, STEP],
  "Shift+ArrowLeft": [-FAR, 0],
  "Shift+ArrowRight": [FAR, 0],
  "Shift+ArrowUp": [0, -FAR],
  "Shift+ArrowDown": [0, FAR],
  "+": "in",
  "Shift++": "in",
  "=": "in",
  "Mod++": "in",
  "Mod+Shift++": "in",
  "Mod+=": "in",
  "-": "out",
  "Mod+-": "out",
  "Mod+0": "actual",
  "Shift+1": "whole",
};

/** What a key does, if it does anything. */
export const actOf = (key: KeyPress): BoardAct | undefined => ACTS[chordOf(key)];
