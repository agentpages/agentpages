import { viewOf } from "./read.js";
import { Refused } from "@agentpages/things";
import type { Snapshot } from "./snapshot.js";
import type { Bench, Targeted } from "./targets.js";

interface Guard {
  ifHash?: string | string[];
  force?: boolean;
}

const hashIn = ({ slides }: Snapshot, { kind, id }: { kind: Targeted["kind"]; id: string }): string | undefined =>
  kind === "slides" ? slides.get(id)?.hash : [...slides.values()].map(({ hashes }) => hashes.get(id)).find((hash) => hash !== undefined);

/** The hash of each thing that was there before the first op, by its id. */
const hashesOf = (was: Snapshot, { kind, ids }: Targeted): Map<string, string> =>
  new Map(
    ids.flatMap((id): [string, string][] => {
      const hash = hashIn(was, { kind, id });
      return hash === undefined ? [] : [[id, hash]];
    }),
  );

const asField = (hashes: readonly string[]): string => `ifHash: ${JSON.stringify(hashes.length === 1 ? hashes[0] : hashes)}`;

/** Refuses to take away what the agent has not read as it is now. What an earlier op of the edit made needs no hash. */
export const mustBeRead = ({ was }: Pick<Bench, "was">, { named, guard: { ifHash, force = false } }: { named: Targeted; guard: Guard }): void => {
  const hashes = hashesOf(was, named);
  if (force || hashes.size === 0) return;
  const [now, sent] = [[...hashes.values()], [ifHash ?? []].flat()];
  const current = [...hashes.keys()].map((id) => viewOf(was, { kind: named.kind === "slides" ? "slide" : "element", id })).join("\n");
  const again = `Look at what is there in \`current\`. If it may go, send ${asField(now)}, or force: true.`;
  if (sent.length !== now.length) throw new Refused({ error: "InvalidParams", code: "guard_missing", current, message: `ifHash: it has ${String(sent.length)} hashes, and takes one for each of ${[...hashes.keys()].join(", ")}. ${again}` });
  const changed = [...hashes.keys()].filter((_, at) => sent[at] !== now[at]);
  if (changed.length > 0) throw new Refused({ error: "Conflict", code: "guard_mismatch", current, message: `ifHash: ${changed.join(", ")} changed since it was read: the hashes are ${sent.join(", ")}, and now ${now.join(", ")}. ${again}` });
};
