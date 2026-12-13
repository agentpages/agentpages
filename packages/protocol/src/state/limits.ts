import { base64Size, utf8Length } from "../common/bytes.js";
import type { JsonObject } from "../common/types.js";
import type { Issue } from "../common/validate.js";
import { problemOf } from "../errors/failure.js";
import type { Problem } from "../errors/types.js";
import type { StateLimits } from "../extension/types.js";
import type { Op } from "./types.js";

export interface CommitCheck {
  ops: Op[];
  limits: StateLimits;
}

const tooManyOps = ({ ops, limits: { maxOpsPerCommit } }: CommitCheck): Issue[] =>
  ops.length > maxOpsPerCommit ? [{ path: ["ops"], message: `there are ${ops.length}, and a commit may have at most ${maxOpsPerCommit}. Send the rest in another.` }] : [];

const sameDocument = (one: Op, other: Op): boolean => one.collection === other.collection && one.id === other.id;

const repeatedDocuments = (ops: Op[]): Issue[] =>
  ops.flatMap((op, opIndex) => {
    const first = ops.findIndex((other) => sameDocument(other, op));
    return first === opIndex ? [] : [{ path: ["ops", opIndex], message: `it is of ${op.collection}/${op.id}, as ops[${first}] is, and a commit has one op for a document. Make them one.` }];
  });

/** Why a commit of well-formed ops is still malformed: too many ops, or two on one document. */
export const commitProblem = (check: CommitCheck): Problem | undefined => {
  const [first, ...rest] = [...tooManyOps(check), ...repeatedDocuments(check.ops)];
  return first && problemOf([first, ...rest]);
};

/** A delete carries no data, which measures as zero bytes. */
const dataBytes = ({ data }: Pick<Op, "op"> & { data?: JsonObject }): number => utf8Length(JSON.stringify(data));

/** What is too large in an op: the update of a merge, or the data of a put. */
const excessOf = (op: Op, { maxUpdateBytes, maxDocumentBytes }: StateLimits): string | undefined => {
  if (op.op === "merge") return base64Size(op.update) > maxUpdateBytes ? `.update: it has ${base64Size(op.update)} bytes, and an update may have at most ${maxUpdateBytes}. Split the change.` : undefined;
  return dataBytes(op) > maxDocumentBytes ? `.data: it has ${dataBytes(op)} bytes as JSON, and a document may have at most ${maxDocumentBytes}. Split it into several, or keep the bulk as a file.` : undefined;
};

/** The op that is beyond a limit of the Store, if any. It is the last thing checked of a request. */
export const commitLimitProblem = ({ ops, limits }: CommitCheck): Problem | undefined =>
  ops
    .flatMap((op, opIndex): Problem[] => {
      const excess = excessOf(op, limits);
      return excess === undefined ? [] : [{ error: "LimitExceeded", message: `ops[${opIndex}]${excess}`, opIndex }];
    })
    .at(0);
