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

/** What keys do only in a show, where no button has them. */
const IN_SHOW: Readonly<Record<string, Act>> = { " ": "next", Enter: "next", Backspace: "back", Escape: "leave", f: "leave" };

type Key = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">;

/** What a key does, if it does anything. */
export const actOf = ({ key, ctrlKey, metaKey, altKey, shiftKey }: Key, isShow: boolean): Act | undefined => {
  if (altKey) return undefined;
  if (ctrlKey || metaKey) return key === "Enter" && !isShow ? "present" : undefined;
  if (isShow && key === " " && shiftKey) return "back";
  return MOVES[key] ?? (isShow ? IN_SHOW[key] : key === "f" ? "present" : undefined);
};
