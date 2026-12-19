import type { CallResult, LiveHandle, State } from "@agentpages/client";
import { AGAIN, BODY, TEXT } from "@agentpages/prose";
import type { Cancel, Commit, Timers } from "@agentpages/protocol";
import * as Y from "yjs";
import { readInto, STORE } from "./copy.js";
import { createGate, type ActGate } from "./gate.js";
import { createOutbox, type Outbox } from "./outbox.js";
import type { DocPorts, DocSession, DocStatus } from "./types.js";

/** How long a person is shown what the Store repaired. */
const NOTICE_MS = 10_000;

type Listen = Parameters<DocSession["watch"]>[0];

interface Run {
  live: LiveHandle;
  /** The person's copy of the document. Null until it was read. */
  doc: Y.Doc | null;
  outbox: Outbox;
  gate: ActGate;
  listeners: Set<Listen>;
  readOnly: boolean;
  /** What the Store repaired of a save, while the person is shown it. */
  notices: readonly string[];
  /** What keeps the document from being current: the live document when its follower is not, or the state when saves go without an answer. */
  behind: Set<LiveHandle | State>;
  /** The oldest update of the last save that did not fit the document, until one fits. */
  misfit: Uint8Array | undefined;
  /** Whether the listeners are about to be told. */
  telling: boolean;
  stop: Cancel;
  timers: Timers;
  /** Ends the wait until what the Store repaired is shown no more. */
  forget: Cancel;
  unwatch: Cancel;
}

const bodyOf = ({ doc }: Run): Y.Text | null => doc?.getText(TEXT) ?? null;

const statusOf = ({ readOnly, behind, outbox, notices }: Run): DocStatus => ({ readOnly, notices, current: behind.size === 0, saved: outbox.unsent().length === 0 });

const tell = (run: Run): void => {
  run.listeners.forEach((listen) => {
    listen(bodyOf(run), statusOf(run));
  });
};

const heard = (run: Run, [part, isCurrent]: [LiveHandle | State, boolean]): void => {
  if (isCurrent) run.behind.delete(part);
  else run.behind.add(part);
  tell(run);
};

/** Tells the listeners once the editor is done with the change it is making. */
const tellSoon = (run: Run): void => {
  if (run.telling) return;
  run.telling = true;
  queueMicrotask(() => {
    run.telling = false;
    tell(run);
  });
};

const listenTo = (run: Run, doc: Y.Doc): void => {
  doc.on("update", (update: Uint8Array, origin: unknown) => {
    if (origin === STORE || run.readOnly) return;
    if (origin === AGAIN) run.outbox.addTo(update);
    else run.outbox.add(update);
    tellSoon(run);
  });
};

/** Shows the document as the Store has it, with what the person has that the Store does not. */
const read = (run: Run, stored: Uint8Array | null): void => {
  const had = run.doc;
  const doc = readInto({ had, stored, unsent: run.outbox.unsent() });
  if (doc !== had) {
    had?.destroy();
    listenTo(run, doc);
    run.doc = doc;
  }
  if (!run.readOnly) run.outbox.resume();
  tell(run);
};

const follow = (run: Run): void => {
  run.stop();
  run.stop = run.live.follow({
    reset: (stored) => {
      run.gate.pass(() => {
        read(run, stored);
      });
    },
    merge: (update) => {
      run.gate.pass(() => {
        if (run.doc !== null) Y.applyUpdate(run.doc, update, STORE);
      });
    },
    current: (current) => {
      heard(run, [run.live, current]);
    },
  });
};

type Failed = Extract<CallResult<Commit>, { ok: false }>;

const isMisfit = ({ fault }: Failed): boolean => fault.kind === "failure" && fault.failure.error === "InvalidParams";

/** Whether nobody knows what became of a save. */
const isUnknown = ({ fault }: Failed): boolean => fault.kind !== "failure" && fault.kind !== "closed";

/**
 * A save that fails is tried again on the document as it is now, if it did not fit an older one or its outcome is
 * unknown. What does not fit twice never fits.
 */
const failed = (run: Run, [outcome, oldest]: [Failed, Uint8Array | undefined]): void => {
  const isTried = isMisfit(outcome) && run.misfit === oldest;
  run.misfit = isMisfit(outcome) ? oldest : run.misfit;
  run.readOnly = isTried || !(isMisfit(outcome) || isUnknown(outcome));
  if (!run.readOnly) follow(run);
};

/** Shows what the Store repaired of a save for a while. */
const notice = (run: Run, { changes }: Commit): void => {
  const notices = changes.flatMap((change) => change.notices ?? []);
  if (notices.length === 0) return;
  run.forget();
  run.notices = notices;
  run.forget = run.timers.after(NOTICE_MS, () => {
    run.notices = [];
    tell(run);
  });
};

const begin = ({ state, timers, access }: DocPorts, tab: string): Run => {
  const live = state.live({ collection: BODY, id: tab });
  const run: Run = {
    live,
    doc: null,
    outbox: createOutbox({
      merge: (update) => live.merge(update),
      timers,
      maxUpdateBytes: state.limits.maxUpdateBytes,
      ended: (outcome, oldest) => {
        if (outcome.ok) notice(run, outcome.value);
        else failed(run, [outcome, oldest]);
        tell(run);
      },
    }),
    gate: createGate(),
    listeners: new Set(),
    readOnly: access === "read",
    behind: new Set([live]),
    notices: [],
    misfit: undefined,
    telling: false,
    stop: () => {},
    timers,
    forget: () => {},
    unwatch: () => {},
  };
  run.unwatch = state.watchUnsent((_unsent, answered) => {
    heard(run, [state, answered]);
  });
  follow(run);
  return run;
};

/** Keeps a person's copy of a tab of a document equal to the Store's, and saves what they type (REL-14 to REL-20). */
export const createDocSession = (ports: DocPorts, tab: string): DocSession => {
  const run = begin(ports, tab);
  return {
    watch: (listen) => {
      run.listeners.add(listen);
      listen(bodyOf(run), statusOf(run));
      return () => {
        run.listeners.delete(listen);
      };
    },
    hold: () => run.gate.hold(),
    flush: () => {
      run.outbox.send();
    },
    close: () => {
      run.stop();
      run.forget();
      run.unwatch();
      run.outbox.close();
      run.listeners.clear();
    },
  };
};
