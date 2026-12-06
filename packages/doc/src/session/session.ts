import { history } from "prosemirror-history";
import { EditorState, type Transaction } from "prosemirror-state";
import { docOf } from "../model/blocks.js";
import { edited } from "./editing.js";
import { refollow } from "./follow.js";
import { announce, type Run, statusOf } from "./run.js";
import { arm, save } from "./save.js";
import type { DocPorts, DocSession } from "./types.js";

const newRun = (ports: DocPorts): Run => {
  const base = docOf([]);
  return {
    ports,
    editor: EditorState.create({ doc: base, plugins: [history(), ...ports.plugins] }),
    base,
    documents: new Map(),
    ready: false,
    current: false,
    saved: true,
    readOnly: false,
    closed: false,
    sending: false,
    unlanded: undefined,
    refused: new Map(),
    batch: ports.limits.maxOpsPerCommit,
    conflicts: 0,
    own: new Set(),
    notice: undefined,
    watchers: new Set(),
    unfollow: () => {},
    unarm: undefined,
    keepNotice: () => {},
  };
};

const edit = (run: Run, transaction: Transaction): void => {
  if (run.readOnly) return;
  run.editor = edited(run, transaction);
  run.saved = false;
  arm(run);
};

const close = (run: Run): void => {
  save(run);
  run.closed = true;
  run.watchers.clear();
  run.unfollow();
  run.unarm?.();
  run.keepNotice();
};

/** An editor of the blocks of a page, in step with the Store while a person types and others write the same page. */
export const createDocSession = (ports: DocPorts): DocSession => {
  const run = newRun(ports);
  refollow(run, arm);
  return {
    editor: () => run.editor,
    dispatch: (transaction) => {
      if (transaction.docChanged) edit(run, transaction);
      else run.editor = run.editor.apply(transaction);
      announce(run);
    },
    watch: (listen) => {
      run.watchers.add(listen);
      listen(run.editor, statusOf(run));
      return () => {
        run.watchers.delete(listen);
      };
    },
    close: () => {
      close(run);
    },
  };
};
