/** What a key does to the view: moves it by a share of its size, or shows the board at another size. */
export type BoardAct = readonly [across: number, down: number] | "in" | "out" | "actual" | "whole";

const STEP = 0.1;

const FAR = 0.5;

/** What keys do. ⌘ counts as Ctrl. */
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
  "=": "in",
  "Ctrl++": "in",
  "Ctrl+=": "in",
  "-": "out",
  "Ctrl+-": "out",
  "Ctrl+0": "actual",
  "Shift+1": "whole",
};

type Key = Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">;

/** A key by what it writes, but Shift with a digit by the digit, as what that writes is another one on each keyboard. */
const nameOf = ({ key, code, shiftKey }: Key): string => (shiftKey && code.startsWith("Digit") ? `Shift+${code.slice(5)}` : `${shiftKey && key.startsWith("Arrow") ? "Shift+" : ""}${key}`);

/** What a key does, if it does anything. */
export const actOf = (key: Key): BoardAct | undefined => (key.altKey ? undefined : ACTS[`${key.ctrlKey || key.metaKey ? "Ctrl+" : ""}${nameOf(key)}`]);
