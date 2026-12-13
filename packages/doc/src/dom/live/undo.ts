import { broughtBack, sayRedone, spansOf, weightOf, yjsOf } from "@agentpages/prose";
import { keymap } from "prosemirror-keymap";
import type { Command, Plugin } from "prosemirror-state";
import * as Y from "yjs";
import { BINDING, type Bound } from "./binding.js";

/** For how long after a change the next one is undone with it. */
const TOGETHER_MS = 500;

/** What says of a change that the one before it is undone with it. */
const JOINED = "joined";

type StackItem = Y.UndoManager["undoStack"][number];

/** The changes of a stack that are undone or redone with one that was on top of it. */
const restOf = (stack: readonly StackItem[], popped: StackItem): StackItem[] => {
  const below = stack.toReversed();
  const last = [popped, ...below].findIndex(({ meta }) => meta.get(JOINED) !== true);
  return below.slice(0, last);
};

/**
 * What a person did, to undo and redo. What is done at once is undone at once, as several changes when one would be more
 * than the Store takes.
 */
const historyOf = ({ text, most }: Bound): Y.UndoManager => {
  let [weight, isJoined] = [0, false];
  let done: StackItem[] = [];
  const manager = new Y.UndoManager([text, spansOf(yjsOf(text))], {
    trackedOrigins: new Set([BINDING]),
    captureTimeout: TOGETHER_MS,
    captureTransaction: (transaction) => {
      if (transaction.origin !== BINDING) return true;
      const added = weightOf(transaction);
      const isTogether = Date.now() - manager.lastChange < TOGETHER_MS;
      isJoined = isTogether && weight + added > most;
      if (isJoined) manager.stopCapturing();
      weight = isTogether && !isJoined ? weight + added : added;
      return true;
    },
  });
  manager.on("stack-item-added", ({ stackItem, origin }) => {
    if (origin === BINDING) stackItem.meta.set(JOINED, isJoined);
  });
  manager.on("stack-item-popped", ({ stackItem, type }) => {
    const stack = type === "undo" ? manager.undoStack : manager.redoStack;
    const rest = restOf(stack, stackItem);
    sayRedone(text, { undone: stackItem, rest, done, most });
    done = rest.length === 0 ? [] : [...done, stackItem];
  });
  return manager;
};

/** The changes of a stack, each with those that are undone or redone with it. */
const togetherIn = (stack: readonly StackItem[]): StackItem[][] =>
  stack.reduce<StackItem[][]>((all, stackItem) => {
    const last = all.at(-1);
    if (last !== undefined && stackItem.meta.get(JOINED) === true) last.push(stackItem);
    else all.push([stackItem]);
    return all;
  }, []);

/** Undoes or redoes while no change of a stack brings back what someone else has put elsewhere since. The next time they may. */
const leavingOthers = (text: Y.Text, [stack, act]: [readonly StackItem[], () => void]): void => {
  const changes = stack.map((stackItem) => ({ stackItem, deletions: stackItem.deletions }));
  const back = broughtBack(text, togetherIn(stack));
  changes.forEach(({ stackItem, deletions }, at) => { stackItem.deletions = back[at] ?? deletions; });
  act();
  changes.forEach(({ stackItem, deletions }) => { stackItem.deletions = deletions; });
};

/** Undoes or redoes one change after another until all that was done at once is. The same then goes for what brings it back. */
const doneAtOnce = (manager: Y.UndoManager, act: "undo" | "redo"): void => {
  const back = act === "undo" ? manager.redoStack : manager.undoStack;
  let isJoined = false;
  do {
    const stackItem = manager[act]();
    if (stackItem === null) return;
    back.at(-1)?.meta.set(JOINED, isJoined);
    isJoined = stackItem.meta.get(JOINED) === true;
  } while (isJoined);
};

/** The keys that undo and redo what the person did, and nothing that others did. */
export const undoing = (bound: Bound): Plugin => {
  const manager = historyOf(bound);
  const doing =
    (act: "undo" | "redo"): Command =>
    () => {
      leavingOthers(bound.text, [act === "undo" ? manager.undoStack : manager.redoStack, () => { doneAtOnce(manager, act); }]);
      return true;
    };
  return keymap({ "Mod-z": doing("undo"), "Mod-y": doing("redo"), "Shift-Mod-z": doing("redo") });
};
