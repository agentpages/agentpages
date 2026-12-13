import { sayRedone, spansOf, undoneNow, weightOf, yjsOf } from "@agentpages/prose";
import { keymap } from "prosemirror-keymap";
import type { Command, Plugin } from "prosemirror-state";
import * as Y from "yjs";
import { BINDING, type Bound } from "./binding.js";

/** For how long after a change the next one is undone with it. */
const TOGETHER_MS = 500;

type StackItem = Y.UndoManager["undoStack"][number];

/** Whether a change is undone or redone with the one before it. */
const joined = new WeakMap<StackItem, boolean>();

/** The changes of a stack that are undone or redone with one that was on top of it. */
const restOf = (stack: readonly StackItem[], popped: StackItem): StackItem[] => {
  const below = stack.toReversed();
  const last = [popped, ...below].findIndex((item) => joined.get(item) !== true);
  return below.slice(0, last);
};

/**
 * What a person did, to undo and redo. What is done at once is undone at once, as several changes when one would be more
 * than the Store takes.
 */
const historyOf = ({ text, most }: Bound): Y.UndoManager => {
  let [weight, isJoined] = [0, false];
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
    if (origin === BINDING) joined.set(stackItem, isJoined);
  });
  manager.on("stack-item-popped", ({ stackItem, type }) => {
    const stack = type === "undo" ? manager.undoStack : manager.redoStack;
    sayRedone(text, { undone: stackItem, rest: restOf(stack, stackItem), most });
  });
  return manager;
};

/** The changes of a stack, each with those that are undone or redone with it. */
const togetherIn = (stack: readonly StackItem[]): StackItem[][] =>
  stack.reduce<StackItem[][]>((all, stackItem) => {
    const last = all.at(-1);
    if (last !== undefined && joined.get(stackItem) === true) last.push(stackItem);
    else all.push([stackItem]);
    return all;
  }, []);

/** Undoes or redoes while the changes of a stack are what they come to beside what others did since. The next time that may be something else. */
const besideOthers = (text: Y.Text, [stack, act]: [readonly StackItem[], () => void]): void => {
  const changes = stack.map((stackItem) => ({ stackItem, was: { deletions: stackItem.deletions, insertions: stackItem.insertions } }));
  const now = undoneNow(text, togetherIn(stack));
  changes.forEach(({ stackItem }, at) => { Object.assign(stackItem, now[at]); });
  act();
  changes.forEach(({ stackItem, was }) => { Object.assign(stackItem, was); });
};

/** Undoes or redoes one change after another until all that was done at once is. The same then goes for what brings it back. */
const doneAtOnce = (manager: Y.UndoManager, act: "undo" | "redo"): void => {
  const back = act === "undo" ? manager.redoStack : manager.undoStack;
  let isJoined = false;
  do {
    const stackItem = manager[act]();
    if (stackItem === null) return;
    const top = back.at(-1);
    if (top !== undefined) joined.set(top, isJoined);
    isJoined = joined.get(stackItem) === true;
  } while (isJoined);
};

/** The keys that undo and redo what the person did, and nothing that others did. */
export const undoing = (bound: Bound): Plugin => {
  const manager = historyOf(bound);
  const doing =
    (act: "undo" | "redo"): Command =>
    () => {
      besideOthers(bound.text, [act === "undo" ? manager.undoStack : manager.redoStack, () => { doneAtOnce(manager, act); }]);
      return true;
    };
  return keymap({ "Mod-z": doing("undo"), "Mod-y": doing("redo"), "Shift-Mod-z": doing("redo") });
};
