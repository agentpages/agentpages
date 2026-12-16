import { type Issue, problemOf } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { blocksOf, idOf } from "../model/places.js";
import { orRefusal, type ProseRefusal } from "../model/refusal.js";
import type { OpChange } from "./change.js";
import { opChangeOf } from "./op.js";
import type { Edits } from "./types.js";

type RefusedOp = ProseRefusal & { opIndex: number };

const issueOf = ({ opIndex, message }: RefusedOp): Issue => ({ path: ["ops", opIndex], message });

/** What is wrong with every op that cannot be made, as one refusal with the code of the first. */
const refusalOf = (refused: readonly RefusedOp[]): ProseRefusal | undefined => {
  const [first, ...rest] = refused;
  if (first === undefined) return undefined;
  const current = [...new Set(refused.flatMap((one) => (one.current === undefined ? [] : [one.current])))].join("\n\n");
  return { ...first, message: problemOf([issueOf(first), ...rest.map(issueOf)]).message, ...(current !== "" && { current }) };
};

/** What every op does to a document, or why those that cannot be done cannot. */
export const changesFor = (doc: Node, { ops, random, names }: Edits): OpChange[] | { refusal: ProseRefusal } => {
  const naming = { taken: new Set<unknown>(blocksOf(doc).map(({ node }) => idOf(node))), random };
  const ok: OpChange[] = [];
  const bad: RefusedOp[] = [];
  for (const [opIndex, op] of ops.entries()) {
    const one = orRefusal(() => opChangeOf(doc, { op, names, naming }));
    if ("refusal" in one) bad.push({ ...one.refusal, opIndex });
    else ok.push(one);
  }
  const refusal = refusalOf(bad);
  return refusal === undefined ? ok : { refusal };
};
