import { history } from "prosemirror-history";
import { EditorState } from "prosemirror-state";
import { docOf } from "../model/blocks.js";
import { editingPlugin } from "./editing.js";
import { refollow } from "./follow.js";
import { announce, type Run, statusOf } from "./run.js";
import { arm, save } from "./save.js";
import type { DocPorts, DocSession } from "./types.js";

const newRun = (ports: DocPorts): Run => {
  const own = new Set<string>();
  const { ids, random, plugins, limits } = ports;
  const editing = editingPlugin({ ids, random, own, maxTreeDepth: limits.maxTreeDepth });
  const base = docOf([]);
  return {
    ports,
    editor: EditorState.create({ doc: base, plugins: [history(), editing, ...plugins] }),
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
    batch: limits.maxOpsPerCommit,
    conflicts: 0,
    own,
    notice: undefined,
    watchers: new Set(),
    unfollow: () => {},
    unarm: undefined,
    keepNotice: () => {},
  };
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
      if (run.readOnly && transaction.docChanged) return;
      run.editor = run.editor.apply(transaction);
      if (transaction.docChanged) {
        run.saved = false;
        arm(run);
      }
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
