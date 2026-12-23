import { isLaterPart, isOfNew, sayRedone, spansOf, threadsHeld, undoneNow, weightOf, yjsOf } from "@agentpages/prose";
import { keymap } from "prosemirror-keymap";
import type { Command, Plugin } from "prosemirror-state";
import * as Y from "yjs";
import { BINDING, type Bound } from "./binding.js";

/** For how long after a change the next one is undone with it. */
const TOGETHER_MS = 500;

type StackItem = Y.UndoManager["undoStack"][number];

/** Whether a change comes so soon after the one before it that it is undone with it, as each part of a change after the first does. */
const isTogether = (transaction: Y.Transaction, last: number): boolean => isLaterPart(transaction) || Date.now() - last < TOGETHER_MS;

/** Whether a change is undone or redone with the one before it. */
const joined = new WeakMap<StackItem, boolean | undefined>();

/**
 * What a person did, to undo and redo. What is done at once is undone at once, as several changes when one would be more
 * than the Store takes. What is said of letters that go stays said, for who moved them meanwhile kept them.
 */
const historyOf = ({ text, most }: Bound): Y.UndoManager => {
  let [weight, last] = [0, 0];
  let isJoined: boolean | undefined;
  const manager = new Y.UndoManager([text, spansOf(yjsOf(text))], {
    trackedOrigins: new Set([BINDING]),
    deleteFilter: (item) => !isOfNew(text, item),
    captureTimeout: Infinity,
    captureTransaction: (transaction) => {
      if (transaction.origin !== BINDING) return true;
      const added = weightOf(transaction);
      const isSoon = isTogether(transaction, last);
      const isOver = added > 0 && weight + added > most;
      if (!isSoon || isOver) manager.stopCapturing();
      isJoined = isSoon && isOver;
      weight = isSoon && !isOver ? weight + added : added;
      last = Date.now();
      return true;
    },
  });
  manager.on("stack-item-added", ({ stackItem }) => {
    joined.set(stackItem, isJoined);
  });
  manager.on("stack-item-popped", ({ stackItem, type }) => {
    const stack = type === "undo" ? manager.undoStack : manager.redoStack;
    sayRedone(text, { undone: stackItem, rest: stack, most });
  });
  return manager;
};

/** The changes of a stack, each with those that are undone or redone with it. */
const togetherIn = ([first, ...rest]: readonly StackItem[]): StackItem[][] => {
  if (first === undefined) return [];
  let current = [first];
  const groups = [current];
  for (const item of rest) {
    if (joined.get(item) === true) current.push(item);
    else {
      current = [item];
      groups.push(current);
    }
  }
  return groups;
};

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

/** The keys that undo and redo what the person did, and nothing that others did. Each thread stays on the block it was on. */
export const undoing = (bound: Bound): Plugin => {
  const manager = historyOf(bound);
  const doing =
    (act: "undo" | "redo"): Command =>
    () => {
      threadsHeld(bound.text, () => { besideOthers(bound.text, [act === "undo" ? manager.undoStack : manager.redoStack, () => { doneAtOnce(manager, act); }]); });
      return true;
    };
  return keymap({ "Mod-z": doing("undo"), "Mod-y": doing("redo"), "Shift-Mod-z": doing("redo") });
};
