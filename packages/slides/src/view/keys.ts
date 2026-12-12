import type { Move } from "../place/moves.js";

/** What a key does. */
export type Act = Move | "present" | "leave";

const MOVES: Readonly<Record<string, Move>> = {
  ArrowRight: "next",
  ArrowDown: "next",
  PageDown: "next",
  ArrowLeft: "back",
  ArrowUp: "back",
  PageUp: "back",
  Home: "first",
  End: "last",
};

/** What keys do where a deck is read. ⌘ counts as Ctrl. */
const IN_STRIP: Readonly<Record<string, Act>> = { ...MOVES, f: "present", "Ctrl+Enter": "present" };

/** What keys do in a show. */
const IN_SHOW: Readonly<Record<string, Act>> = { ...MOVES, " ": "next", "Shift+ ": "back", Enter: "next", Backspace: "back", Escape: "leave", f: "leave" };

type Key = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">;

/** A key with those held with it, such as `Ctrl+Enter`. Shift counts only for Space: with the others it changes nothing here. */
const chordOf = ({ key, ctrlKey, metaKey, altKey, shiftKey }: Key): string => {
  const held = [...(ctrlKey || metaKey ? ["Ctrl"] : []), ...(altKey ? ["Alt"] : []), ...(shiftKey && key === " " ? ["Shift"] : [])];
  return [...held, key].join("+");
};

/** What a key does, if it does anything. */
export const actOf = (key: Key, isShow: boolean): Act | undefined => (isShow ? IN_SHOW : IN_STRIP)[chordOf(key)];
