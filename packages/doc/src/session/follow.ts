import type { Follower } from "@agentpages/client";
import type { Commit } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { COLLECTION } from "../kinds.js";
import { docOf } from "../model/blocks.js";
import { afterLanding, blocksIn, changedByOther, hasLanded, merge, overrules, type Versions } from "./merge.js";
import { forgive } from "./outbox.js";
import { announce, notify, type Run } from "./run.js";
import { cursorBlock, showing } from "./show.js";

/** What the Store has and what the editor shows. A commit of this session that came back is no change of the Store's. */
const versionsOf = (run: Run, theirs: Node): Versions => {
  const versions = { was: blocksIn(run.base), theirs: blocksIn(theirs), mine: blocksIn(run.editor.doc) };
  const { unlanded } = run;
  if (unlanded === undefined || !hasLanded(versions, unlanded)) return versions;
  run.unlanded = undefined;
  return afterLanding(versions, unlanded);
};

/** Tells the person what a merge did to their work. */
const tell = (run: Run, { versions, merged }: { versions: Versions; merged: Set<unknown> }): void => {
  const at = cursorBlock(run.editor);
  if ([...versions.mine.keys()].some((id) => id === at) && !merged.has(at)) notify(run, "removed-by-other");
  if (overrules(versions)) notify(run, "kept-yours");
};

/** Takes what the Store has into the editor, around what the person has not saved. */
const takeIn = (run: Run): void => {
  const base = docOf([...run.documents.values()]);
  const versions = versionsOf(run, base);
  const merged = merge(versions, run.ports.limits.maxTreeDepth);
  tell(run, { versions, merged: new Set(merged.map(({ id }) => id)) });
  changedByOther(versions).forEach((id) => {
    run.own.delete(id);
  });
  const shown = showing(run.editor, docOf(merged));
  if (shown.docChanged) run.editor = run.editor.apply(shown);
  run.base = base;
};

const applyTo = ({ documents }: Run, { changes }: Commit): void => {
  changes.forEach(({ id, document }) => {
    if (document === null) documents.delete(id);
    else documents.set(id, document);
  });
};

/** Ends a list: the commits after it made its blocks one tree. */
const getReady = (run: Run): void => {
  takeIn(run);
  run.ready = true;
  run.unlanded = undefined;
};

const followerOf = (run: Run, arm: (run: Run) => void): Follower => ({
  reset: (documents) => {
    run.ready = false;
    run.documents = new Map(documents.map((document) => [document.id, document]));
  },
  apply: (commit) => {
    applyTo(run, commit);
    if (!run.ready) return;
    takeIn(run);
    arm(run);
    announce(run);
  },
  current: (current) => {
    run.current = current;
    if (current && !run.ready) getReady(run);
    if (current) forgive(run.refused);
    arm(run);
    announce(run);
  },
});

/** Reads the Store's blocks and follows them, in place of any earlier following. */
export const refollow = (run: Run, arm: (run: Run) => void): void => {
  run.unfollow();
  run.ready = false;
  run.unfollow = run.ports.state.follow({ scope: "page", collections: [COLLECTION] }, followerOf(run, arm));
};
