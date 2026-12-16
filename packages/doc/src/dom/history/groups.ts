import type { Actor, Revision } from "@agentpages/protocol";
import type { Names } from "../../shelf/shelf.js";

/** How far apart two revisions of one author may be to be one version. */
const RUN_MS = 10 * 60 * 1000;

/** Revisions of one author, each at most ten minutes after the one before: one version to a person. */
export interface Batch {
  /** Newest first. */
  revisions: Revision[];
  newest: Revision;
  oldest: Revision;
  author: string;
}

const actorKey = (actor: Actor): string => (actor.kind === "viewer" ? `viewer:${actor.id}` : actor.kind);

const authorOf = (by: Actor, { people, viewer }: Names): string => {
  if (by.kind === "agent") return "Agent";
  if (by.kind === "anonymous") return "Someone";
  if (by.id === viewer?.id) return "You";
  return people.find(({ id }) => id === by.id)?.name ?? "Someone";
};

const isNear = (newer: Revision, older: Revision): boolean => Date.parse(newer.at) - Date.parse(older.at) <= RUN_MS;

/** Revisions, newest first, as versions. */
export const versionsOf = (revisions: readonly Revision[], names: Names): Batch[] => {
  const versions: Batch[] = [];
  for (const revision of revisions) {
    const last = versions.at(-1);
    if (last !== undefined && actorKey(last.oldest.by) === actorKey(revision.by) && isNear(last.oldest, revision)) {
      last.revisions.push(revision);
      last.oldest = revision;
    } else versions.push({ revisions: [revision], newest: revision, oldest: revision, author: authorOf(revision.by, names) });
  }
  return versions;
};

const timeOf = (at: string): string => new Date(at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** When a version was made, from its first revision to its last. */
export const whenOf = ({ newest, oldest }: Batch): string => {
  const [end, start] = [timeOf(newest.at), timeOf(oldest.at)];
  return end === start ? end : `${start} – ${end}`;
};
