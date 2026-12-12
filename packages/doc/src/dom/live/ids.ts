import { namedCells, repairIds } from "@agentpages/prose";
import { Plugin } from "prosemirror-state";
import { COMPLETING, isOwn } from "./binding.js";

/** Gives every block and row that the person makes an id of its own, every cell a column, and a block to letters that had none. */
export const ids = (random: () => number): Plugin =>
  new Plugin({
    appendTransaction: ([first], ...[, { tr }]) => {
      if (!isOwn(first ?? tr)) return null;
      namedCells(tr, random);
      repairIds(tr, random);
      return tr.docChanged ? tr.setMeta(COMPLETING, true) : null;
    },
  });
