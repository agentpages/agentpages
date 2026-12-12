import { LOOSE, repairIds } from "@agentpages/prose";
import { Plugin } from "prosemirror-state";
import { isOwn } from "./binding.js";

/** Gives every block that the person makes an id of its own, and a block to letters that had none. */
export const ids = (random: () => number): Plugin =>
  new Plugin({
    appendTransaction: ([first], ...[, { tr }]) => {
      if (!isOwn(first ?? tr)) return null;
      tr.doc.forEach((node, pos) => {
        if (node.attrs.id === LOOSE) tr.setNodeAttribute(pos, "id", null);
      });
      repairIds(tr, random);
      return tr.docChanged ? tr : null;
    },
  });
