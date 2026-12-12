import { repairIds } from "@agentpages/prose";
import { Plugin, type Transaction } from "prosemirror-state";
import { BINDING } from "./binding.js";
import { LOOSE } from "./steps.js";

const isOwn = (transaction: Transaction): boolean => transaction.docChanged && transaction.getMeta(BINDING) === undefined;

/** Gives every block that the person makes an id of its own, and a block to letters that had none. */
export const ids = (random: () => number): Plugin =>
  new Plugin({
    appendTransaction: (transactions, ...[, { tr }]) => {
      if (!transactions.some(isOwn)) return null;
      tr.doc.forEach((node, pos) => {
        if (node.attrs.id === LOOSE) tr.setNodeAttribute(pos, "id", null);
      });
      repairIds(tr, random);
      return tr.docChanged ? tr : null;
    },
  });
