import { Fragment, type Node } from "prosemirror-model";
import { type ProseRefusal, Refused } from "../model/refusal.js";
import { changeLines } from "../read/lines.js";
import { identified, namingIn, type Random, repairIds } from "../model/ids.js";
import { applied, clashIn } from "./apply.js";
import type { OpChange } from "./change.js";
import { changesFor } from "./changes.js";
import { settled } from "./references.js";
import { namedCells } from "./tables/repair.js";
import type { EditResult, Edits } from "./types.js";

const clashRefusal = ([first, second]: [number, number]): ProseRefusal => {
  const message = `Ops ${String(first)} and ${String(second)} change the same words or blocks. Make them one op, or send one after the other.`;
  return { ...new Refused("overlap", { message }).refusal, opIndex: second };
};

/** Changes whose new blocks have ids before they are written, so that nothing is written twice. */
const namedIn = (doc: Node, { changes, random }: { changes: readonly OpChange[]; random: Random }): OpChange[] => {
  const naming = namingIn(doc, random);
  const named = (content: Fragment): Fragment => Fragment.from(content.content.map((node) => identified(node, naming)));
  return changes.map((change) => ({ ...change, splices: change.splices.map(({ content, ...range }) => ({ ...range, content: named(content) })) }));
};

/**
 * Edits a document, every block of which has an id. Every target is looked for in the document as it is before the
 * first op, so that an op can neither see nor change what another one writes. Either every op is done or none.
 */
export const edit = (doc: Node, { ops, random }: Edits): EditResult => {
  const changes = changesFor(doc, { ops, random });
  if ("refusal" in changes) return changes;
  const clash = clashIn(changes);
  if (clash !== undefined) return { refusal: clashRefusal(clash) };
  const transform = applied(doc, namedIn(doc, { changes, random }));
  namedCells(transform, random);
  repairIds(transform, random);
  const notices = new Set([...changes.flatMap((change) => change.notices), ...settled(transform, doc)]);
  if (transform.doc.eq(doc)) notices.add("Nothing changed.");
  return { transform, text: changeLines(doc, transform.doc), notices: [...notices] };
};
