import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { identified, type Naming } from "../model/ids.js";
import { isBlank, isTable } from "../model/places.js";
import { squared } from "../model/tables/square.js";
import { broughtIn } from "./brought.js";
import { documentIn, textOf } from "./fold.js";
import { straysHomed } from "./strays.js";
import { writtenAndSaid } from "./write.js";

const TABLES_MENDED = "Rows and columns that people changed at once were made whole again.";

const isEnd = ({ type }: Node): boolean => type.name === "end";

/** Whether a block is what is left of a table, or an empty cell of one. */
const isRest = (node: Node, before: Node | undefined): boolean => isEnd(node) || (isBlank(node) && before !== undefined && isEnd(before));

/**
 * Makes every table whole, takes away what is left of one that someone removed while another person changed it, and
 * says what it did. Every block has an id by then.
 */
export const tablesMended = (yjs: Y.Doc, { naming, isNew }: { naming: Naming; isNew?: ((id: Y.ID) => boolean) | undefined }): string[] => {
  const [was, text] = [documentIn(yjs), textOf(yjs)];
  const squaring = { brought: isNew === undefined ? new Set<string>() : broughtIn(text, isNew), random: naming.random };
  const nodes = isNew === undefined ? was.children : straysHomed(text, { blocks: was.children, isNew });
  const stay = nodes.filter((node, at) => !isRest(node, nodes[at - 1]));
  const blocks = stay.flatMap((node) => (isTable(node) ? squared(node, squaring).map((one) => identified(one, naming)) : [node]));
  const now = was.type.create(was.attrs, blocks);
  if (now.eq(was)) return [];
  writtenAndSaid(yjs, [was, now]);
  return blocks.every((node) => was.children.some((other) => other.eq(node))) ? [] : [TABLES_MENDED];
};
