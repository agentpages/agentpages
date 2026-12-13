import { type DocOp, type Issue, problemOf } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { Naming } from "../model/ids.js";
import { blocksOf, idOf } from "../model/places.js";
import { orRefusal, type ProseRefusal } from "../model/refusal.js";
import type { OpChange } from "./change.js";
import { identified } from "./footnotes.js";
import { lossesOf } from "./losses.js";
import { changeFor } from "./ops.js";
import type { Edits } from "./types.js";

const changeOfOp = (doc: Node, { op, naming }: { op: DocOp; naming: Naming }): OpChange => {
  const change = identified(changeFor(doc, op), naming);
  return op.op === "replace" ? { ...change, notices: [...change.notices, ...lossesOf(doc, change)] } : change;
};

type Made = OpChange | { refusal: ProseRefusal };

const isRefused = (made: Made): made is { refusal: ProseRefusal } => "refusal" in made;

const isMade = (made: Made): made is OpChange => !isRefused(made);

/** What is wrong with every op that cannot be made, as one refusal with the code of the first. */
const refusalOf = (made: readonly Made[]): ProseRefusal | undefined => {
  const refused = made.flatMap((one, opIndex) => (isRefused(one) ? [{ ...one.refusal, opIndex }] : []));
  const [first, ...rest] = refused.map(({ opIndex, message }): Issue => ({ path: ["ops", opIndex], message }));
  const current = [...new Set(refused.flatMap((one) => (one.current === undefined ? [] : [one.current])))].join("\n\n");
  return refused[0] && first && { ...refused[0], message: problemOf([first, ...rest]).message, ...(current !== "" && { current }) };
};

/** What every op does to a document, or why those that cannot be done cannot. */
export const changesFor = (doc: Node, { ops, random }: Edits): OpChange[] | { refusal: ProseRefusal } => {
  const naming = { taken: new Set<unknown>(blocksOf(doc).map(({ node }) => idOf(node))), random };
  const made = ops.map((op) => orRefusal(() => changeOfOp(doc, { op, naming })));
  const refusal = refusalOf(made);
  return refusal === undefined ? made.filter(isMade) : { refusal };
};
