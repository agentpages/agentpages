import type { ThreadScreen } from "../../types.js";
import type { Make } from "../make.js";
import type { Part } from "../part.js";
import type { Commenting } from "./commenting.js";
import { createThread } from "./thread.js";

/** Every thread, oldest first. A thread keeps its element, and so what the viewer does in it. */
export const createThreads = (make: Make, commenting: Commenting): Part<ThreadScreen[]> => {
  const element = make("ol", {});
  const parts = new Map<string, Part<ThreadScreen>>();
  const add = (id: string): Part<ThreadScreen> => {
    const part = createThread(make, [commenting, id]);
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
