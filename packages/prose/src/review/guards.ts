import type { DocOp } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { LetterRange, OpChange } from "../edit/change.js";
import { type ProseRefusal, type RefusalCode, Refused } from "../model/refusal.js";
import { anchorsIn, type Author, coversIn, isBy, isSuggesting, suggestionsIn } from "./marks.js";

/** The ops that can be made as suggestions. */
const PROPOSABLE: ReadonlySet<DocOp["op"]> = new Set(["insert", "replace", "delete", "move", "set"]);

/** Whether an op can be a suggestion. How the whole document looks cannot. */
const isProposable = (op: DocOp): boolean => PROPOSABLE.has(op.op) && !(op.op === "set" && "root" in op.target);

const refusalAt = (code: RefusalCode, { message, opIndex }: { message: string; opIndex: number }): ProseRefusal => ({ ...new Refused(code, { message }).refusal, opIndex });

/** Why an op cannot be a suggestion. */
export const notProposable = (ops: readonly DocOp[]): ProseRefusal | undefined => {
  const opIndex = ops.findIndex((op) => !isProposable(op));
  const op = ops[opIndex]?.op;
  return op === undefined ? undefined : refusalAt("not_proposable", { message: `This ${op} cannot be a suggestion. Suggest an insert, a replace, a delete, a move or a set of blocks, or send it without suggest.`, opIndex });
};

/** Who proposed something in a range, when it is someone else. */
const otherIn = (doc: Node, { from, to, by }: LetterRange & { by: Author }): string | undefined => {
  let other: string | undefined;
  doc.nodesBetween(from, to, (node) => {
    const theirs = coversIn(node).find((cover) => isSuggesting(cover) && !isBy(by)(cover));
    if (theirs !== undefined) other ??= String(theirs.fields.s);
  });
  return other;
};

/** Why changes cannot be made over what someone else proposes, which they must accept or reject first. */
export const openSuggestion = (doc: Node, { changes, by }: { changes: readonly OpChange[]; by: Author }): ProseRefusal | undefined => {
  for (const [opIndex, { reach }] of changes.entries()) {
    const other = reach.filter(({ from, to }) => from < to).map((range) => otherIn(doc, { ...range, by })).find((found) => found !== undefined);
    if (other !== undefined) {
      const message = `Suggestion ${other} of someone else is open there. Ask your person to accept or reject it first, or edit other words.`;
      return refusalAt("suggestion_open", { message, opIndex });
    }
  }
  return undefined;
};

/** An op that decides on a suggestion. */
export const isDecision = (op: DocOp): op is Extract<DocOp, { op: "accept" | "reject" }> => op.op === "accept" || op.op === "reject";

/** Refuses a decision on a suggestion that the document does not have. */
export const checkSuggestion = (doc: Node, suggestion: string): void => {
  const open = suggestionsIn(doc);
  if (suggestion === "all" ? open.size > 0 : open.has(suggestion)) return;
  throw new Refused("suggestion_none", { message: `No suggestion is ${suggestion}. Read the document for the ids after \`s=\`, \`ins=\`, \`del=\`, \`set=\` and \`move=\`.` });
};

const detachOf = ({ detach }: { op: string; detach?: readonly string[] }): readonly string[] | undefined => detach;

const allowedIn = (ops: readonly DocOp[]): ReadonlySet<string | undefined> => new Set(ops.flatMap(detachOf));

/** Why an edit cannot leave threads without words: its ops do not name them in `detach`. */
export const detachedThreads = (was: Node, { now, ops }: { now: Node; ops: readonly DocOp[] }): ProseRefusal | undefined => {
  const kept = anchorsIn(now);
  const allowed = allowedIn(ops);
  const lost = [...anchorsIn(was)].filter((thread) => !kept.has(thread) && !allowed.has(thread));
  if (lost.length === 0) return undefined;
  const message = `This removes every word of the threads ${lost.join(", ")}. Edit around them, or, if you mean to, send detach: ${JSON.stringify(lost)} on the op.`;
  return new Refused("anchors_affected", { message }).refusal;
};
