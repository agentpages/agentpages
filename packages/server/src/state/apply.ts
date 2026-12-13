import { type Actor, type Change, type Commit, type Issue, problemOf, toBase64 } from "@agentpages/protocol";
import type { Edition } from "../live/edition.js";
import { recordOf, type Refusal } from "../pipeline/index.js";
import { type Before, isChange, type Pending } from "./records.js";

/** `ifRevision: 0` asks that the document does not exist. Any other asks for the value of its counter. */
const isStale = ({ op, revision, stored }: Pending): boolean => {
  const ifRevision = "ifRevision" in op ? op.ifRevision : undefined;
  if (ifRevision === undefined) return false;
  return ifRevision === 0 ? stored !== undefined : ifRevision !== revision;
};

const MOST_SHOWN = 2000;

const shown = (data: string): string => (data.length > MOST_SHOWN ? `${data.slice(0, MOST_SHOWN)}… (cut: state_get has the rest)` : data);

/** What the Store has of the document of an op, for whoever decides again. */
const nowOf = ({ op, revision, stored }: Pending): string[] => (stored === undefined ? [] : [`${op.collection}/${op.id} at revision ${revision}: ${shown(JSON.stringify(recordOf(stored).data))}`]);

const staleText = ({ op, revision, stored }: Pending): string => {
  const name = `${op.collection}/${op.id}`;
  if (stored === undefined) return `${name} does not exist. To create it, send ifRevision: 0.`;
  return `${name} is at revision ${revision}, and current has what it says now. Make your change in that, then send ifRevision: ${revision}.`;
};

/** Section 4.1 of the spec: every op whose `ifRevision` no longer holds. */
export const stale = ({ pending }: Before): Refusal | undefined => {
  const [first, ...rest] = pending.flatMap((each, opIndex): Issue[] => (isStale(each) ? [{ path: ["ops", opIndex, "ifRevision"], message: staleText(each) }] : []));
  const current = pending.filter(isStale).flatMap(nowOf);
  return first && { ...problemOf([first, ...rest]), error: "Conflict", ...(current.length > 0 && { current: current.join("\n") }) };
};

const isMissing = ({ op, stored }: Pending): boolean => op.op === "delete" && stored === undefined;

/** Every op of an agent that deletes what is not there. */
export const missing = ({ pending }: Before): Refusal | undefined => {
  const [first, ...rest] = pending.flatMap((each, opIndex): Issue[] =>
    isMissing(each) ? [{ path: ["ops", opIndex, "id"], message: `there is no ${each.op.collection}/${each.op.id} to delete. If it should be gone, leave this op out; or else state_list has the ids there are.` }] : [],
  );
  return first && { ...problemOf([first, ...rest]), error: "NotFound" };
};

/** When a commit is made, by whom, and under which `opId`. */
export interface Stamp {
  opId: string;
  at: string;
  by: Actor;
}

/** What the change of a live document carries beside the document. */
const broughtBy = (edition: Edition | undefined): Pick<Change, "update" | "notices"> => {
  if (edition === undefined || edition.change === null) return {};
  const { update, notices } = edition.change;
  return { update: toBase64(update), ...(notices.length > 0 && { notices }) };
};

const changesOf = ({ at, by }: Stamp, pending: Pending): Change[] => {
  if (!isChange(pending)) return [];
  const { op, revision } = pending;
  const counted = { collection: op.collection, id: op.id, revision: revision + 1 };
  const document = { ...counted, data: op.op === "put" ? op.data : {}, updatedAt: at, updatedBy: by };
  return [{ ...counted, document: op.op === "delete" ? null : document, ...broughtBy(pending.edition) }];
};

/** The next commit of a scope: what its ops change, in their order. A delete of a missing document changes nothing. */
export const applied = ({ seq, pending }: Before, stamp: Stamp): Commit => ({
  seq: seq + 1,
  ...stamp,
  changes: pending.flatMap((each) => changesOf(stamp, each)),
});
