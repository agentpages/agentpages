import type { Shell } from "../../types.js";
import type { Make } from "../make.js";
import type { Part } from "../part.js";
import { createThread, type ShownThread } from "./thread.js";

/** Every thread, oldest first. A thread keeps its element, and so what the viewer does in it. */
export const createThreads = (make: Make, shell: Shell): Part<ShownThread[]> => {
  const element = make("ol", {});
  const parts = new Map<string, Part<ShownThread>>();
  const add = (id: string): Part<ShownThread> => {
    const part = createThread(make, [shell, id]);
    parts.set(id, part);
    element.append(part.element);
    return part;
  };
  return {
    element,
    show: (threads) => {
      threads.forEach((shown) => {
        const part = parts.get(shown.thread.id) ?? add(shown.thread.id);
        part.show(shown);
      });
    },
  };
};
