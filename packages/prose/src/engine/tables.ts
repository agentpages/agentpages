import type { LiveDocument } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import * as Y from "yjs";
import { mendedAfterMerge } from "../edit/tables/repair.js";
import { isTable } from "../model/places.js";
import { broughtBy } from "./admit.js";
import { documentIn, fragmentOf } from "./fold.js";
import { tableAround } from "./touched.js";
import { renamed, written } from "./write.js";
import { identified, randomIn, writing } from "./writing.js";

/** Whether a transaction brought something into a table, or deleted something in one. */
export const changesTable = (transaction: Y.Transaction): boolean => {
  const fragment = fragmentOf(transaction.doc);
  const touched: (Y.Item | Y.GC | Y.Skip)[] = broughtBy(transaction);
  Y.iterateDeletedStructs(transaction, transaction.deleteSet, (struct) => {
    touched.push(struct);
  });
  return touched.some((struct) => struct instanceof Y.Item && tableAround(fragment, struct.parent) !== undefined);
};

const TABLES_MENDED = "Rows and columns that people changed at once were made whole again.";

/**
 * Makes whole the tables that people changed at once, by the tables as they were before, and gives an id of its own to
 * every block and row, and says what it did.
 */
export const tablesMended = (yjs: Y.Doc, { document, before }: { document: LiveDocument; before: readonly Node[] }): string[] => {
  const was = documentIn(yjs);
  const { named, now } = mendedAfterMerge(was, { lost: [], before, random: randomIn(yjs, document) });
  let given = 0;
  writing(yjs, [
    document,
    () => {
      given = renamed(fragmentOf(yjs), [was, named]);
      written(yjs, [named, now]);
    },
  ]);
  const isMended = now.children.filter(isTable).some((table) => !before.some((other) => other.eq(table)) && !named.children.some((other) => other.eq(table)));
  return [...(given > 0 ? [identified(given)] : []), ...(isMended ? [TABLES_MENDED] : [])];
};
