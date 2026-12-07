import type { Cancel, Document } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import type { BlockChange } from "./merge.js";
import type { Refused } from "./outbox.js";
import type { DocNotice, DocPorts, DocStatus } from "./types.js";

/** How long a notice is shown. */
const NOTICE_MS = 10_000;

/** A session: what the editor shows, what the Store has, and what is being done about the difference. */
export interface Run {
  ports: DocPorts;
  editor: EditorState;
  /** The Store's document, as the editor has taken it in. */
  base: Node;
  /** The Store's blocks, as the follower has them. */
  documents: Map<string, Document>;
  /** Whether `documents` are one tree. They may be none from a list until the commits after it. */
  ready: boolean;
  current: boolean;
  saved: boolean;
  readOnly: boolean;
  closed: boolean;
  /** Whether a commit has no answer yet. */
  sending: boolean;
  /** What the last commit changes, until it comes back as a change of the Store or is known to have failed. Then nothing. */
  unlanded: ReadonlySet<BlockChange>;
  /** The revisions that the last commit gave to blocks, if the Store is known to have taken it. */
  accepted: Map<string, number>;
  refused: Refused;
  /** The most ops of the next commit. */
  batch: number;
  /** How many commits in a row failed for being based on stale blocks. */
  conflicts: number;
  /** How often the follower said whether it is current, and before which of those times nothing is sent. */
  syncs: number;
  resumeAt: number;
  /** The ids of the blocks that the person made or deleted, the only ones that undo and redo delete. */
  own: Set<string>;
  /**
   * The blocks that another changed or deleted, each with how many of the edits that can be undone and redone are older
   * than that: those leave the block alone.
   */
  guarded: Map<string, number>;
  notice: DocNotice | undefined;
  watchers: Set<(editor: EditorState, status: DocStatus) => void>;
  /** Ends the following of the Store. */
  unfollow: Cancel;
  /** Ends the wait before the next save. Undefined when there is none. */
  unarm: Cancel | undefined;
  /** Ends the wait until the notice goes away. */
  keepNotice: Cancel;
}

export const statusOf = ({ saved, current, readOnly, refused, notice }: Run): DocStatus => ({
  saved,
  current,
  readOnly,
  refused: [...refused.keys()],
  ...(notice === undefined ? {} : { notice }),
});

export const announce = (run: Run): void => {
  run.watchers.forEach((listen) => {
    listen(run.editor, statusOf(run));
  });
};

const dropNotice = (run: Run): void => {
  run.notice = undefined;
  run.keepNotice = () => {};
  announce(run);
};

export const notify = (run: Run, notice: DocNotice): void => {
  run.keepNotice();
  run.notice = notice;
  run.keepNotice = run.ports.timers.after(NOTICE_MS, () => {
    dropNotice(run);
  });
};
