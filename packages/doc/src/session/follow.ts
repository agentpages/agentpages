import type { Follower } from "@agentpages/client";
import type { Commit } from "@agentpages/protocol";
import { COLLECTION } from "../kinds.js";
import { docOf } from "../model/blocks.js";
import { after, type BlockChange, type Blocks, blocksIn, changedByOther, merge, overrules, type Versions } from "./merge.js";
import { forgive } from "./outbox.js";
import { announce, notify, type Run } from "./run.js";
import { cursorBlock, madeAnew, showing } from "./show.js";
import { guard } from "./travel.js";

/** Tells the person what a merge did to their work. */
const tell = (run: Run, { versions, merged }: { versions: Versions; merged: Set<unknown> }): void => {
  const at = cursorBlock(run.editor);
  if ([...versions.mine.keys()].some((id) => id === at) && !merged.has(at)) notify(run, "removed-by-other");
  if (overrules(versions)) notify(run, "kept-yours");
};

/** Takes what the Store has into the editor, around what the person has not saved. The changes `own` are the session's doing. */
const takeIn = (run: Run, own: (theirs: Blocks) => BlockChange[]): void => {
  const base = docOf([...run.documents.values()]);
  const theirs = blocksIn(base);
  const versions = { was: after(blocksIn(run.base), own(theirs)), theirs, mine: blocksIn(run.editor.doc) };
  const merged = merge(versions, run.ports.limits.maxTreeDepth);
  tell(run, { versions, merged: new Set(merged.map(({ id }) => id)) });
  const doc = docOf(merged);
  guard(run, [...changedByOther(versions), ...madeAnew(run.editor.doc, doc)]);
  run.editor = run.editor.apply(showing(run.editor, doc));
  run.base = base;
};

const applyTo = ({ documents }: Run, { changes }: Commit): void => {
  changes.forEach(({ id, document }) => {
    if (document === null) documents.delete(id);
    else documents.set(id, document);
  });
};

/** Takes in a commit. All that a commit of the session's own changes is its doing, down to what the Store deleted along (TREE-5). */
const takeCommit = (run: Run, { changes, isOwn }: { changes: Commit["changes"]; isOwn: boolean }): void => {
  const own = isOwn ? changes : [];
  takeIn(run, (theirs) => own.map(({ id }) => theirs.get(id) ?? { id, data: null }));
  if (isOwn) run.unlanded = undefined;
};

/** Whether a block was listed after the Store took the block from the session: as that put it, or as another left it since. */
const isListed = (run: Run, { change: { id, data }, theirs }: { change: BlockChange; theirs: Blocks }): boolean => {
  const [listed, taken] = [run.documents.get(id), run.accepted.get(id)];
  if (data === null || JSON.stringify(theirs.get(id)?.data) === JSON.stringify(data)) return data !== null;
  if (listed === undefined) return taken !== undefined && blocksIn(run.base).has(id);
  return listed.revision >= (taken ?? Infinity);
};

/** Ends a list: the commits after it made its blocks one tree. */
const getReady = (run: Run): void => {
  const { unlanded = [] } = run;
  takeIn(run, (theirs) => unlanded.filter((change) => isListed(run, { change, theirs })));
  run.ready = true;
  run.unlanded = undefined;
};

const followerOf = (run: Run, arm: (run: Run) => void): Follower => ({
  reset: (documents) => {
    run.ready = false;
    run.documents = new Map(documents.map((document) => [document.id, document]));
  },
  apply: (commit, isOwn) => {
    applyTo(run, commit);
    if (!run.ready) return;
    takeCommit(run, { ...commit, isOwn });
    arm(run);
    announce(run);
  },
  current: (current) => {
    run.current = current;
    run.paused = false;
    if (current && !run.ready) getReady(run);
    if (current) forgive(run.refused);
    arm(run);
    announce(run);
  },
});

/** Reads the Store's blocks and follows them, in place of any earlier following. */
export const refollow = (run: Run, arm: (run: Run) => void): void => {
  run.unfollow();
  run.unfollow = run.ports.state.follow({ scope: "page", collections: [COLLECTION] }, followerOf(run, arm));
};
