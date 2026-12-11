import { namedCells, repairIds } from "@agentpages/prose";
import { ySyncPluginKey } from "@tiptap/y-tiptap";
import { Plugin, type Transaction } from "prosemirror-state";

const isOwn = (transaction: Transaction): boolean => {
  const change: unknown = transaction.getMeta(ySyncPluginKey);
  return transaction.docChanged && change === undefined;
};

/** Gives every block that the person makes an id of its own, and every cell a column. The Store repairs the rest of a table. */
export const ids = (random: () => number): Plugin =>
  new Plugin({
    appendTransaction: (transactions, ...[, { tr }]) => {
      if (!transactions.some(isOwn)) return null;
      namedCells(tr, random);
      repairIds(tr, random);
      return tr.docChanged ? tr : null;
    },
  });
