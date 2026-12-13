import type { LiveHandle, CallResult } from "@agentpages/client";
import { AGAIN, BODY, MAIN, TEXT } from "@agentpages/prose";
import type { Cancel, Commit } from "@agentpages/protocol";
import * as Y from "yjs";
import { readInto, STORE } from "./copy.js";
import { createGate, type ActGate } from "./gate.js";
import { createOutbox, type Outbox } from "./outbox.js";
import type { DocPorts, DocSession, DocStatus } from "./types.js";

type Listen = Parameters<DocSession["watch"]>[0];

interface Run {
  live: LiveHandle;
  /** The person's copy of the document. Null until it was read. */
  doc: Y.Doc | null;
  outbox: Outbox;
  gate: ActGate;
  listeners: Set<Listen>;
  status: DocStatus;
  /** Whether the follower is current. */
  following: boolean;
  /** Whether no save goes without an answer. */
  answered: boolean;
  /** The oldest update of the last save that did not fit the document, until one fits. */
  misfit: Uint8Array | undefined;
  /** Whether the listeners are about to be told. */
  telling: boolean;
  stop: Cancel;
  unwatch: Cancel;
}

const bodyOf = ({ doc }: Run): Y.Text | null => doc?.getText(TEXT) ?? null;

const tell = (run: Run): void => {
  run.status.saved = run.outbox.unsent().length === 0;
  run.status.current = run.following && run.answered;
  run.listeners.forEach((listen) => {
    listen(bodyOf(run), { ...run.status });
  });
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
    if (origin === STORE || run.status.readOnly) return;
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
  if (!run.status.readOnly) run.outbox.resume();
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
      run.following = current;
      tell(run);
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
  run.status.readOnly = isTried || !(isMisfit(outcome) || isUnknown(outcome));
  if (!run.status.readOnly) follow(run);
};

const begin = ({ state, timers, access }: DocPorts): Run => {
  const live = state.live({ collection: BODY, id: MAIN });
  const run: Run = {
    live,
    doc: null,
    outbox: createOutbox({
      merge: (update) => live.merge(update),
      timers,
      maxUpdateBytes: state.limits.maxUpdateBytes,
      ended: (outcome, oldest) => {
        if (!outcome.ok) failed(run, [outcome, oldest]);
        tell(run);
      },
    }),
    gate: createGate(),
    listeners: new Set(),
    status: { saved: true, current: false, readOnly: access === "read" },
    following: false,
    answered: true,
    misfit: undefined,
    telling: false,
    stop: () => {},
    unwatch: () => {},
  };
  run.unwatch = state.watchUnsent((_unsent, answered) => {
    run.answered = answered;
    tell(run);
  });
  follow(run);
  return run;
};

/** Keeps a person's copy of the document of a page equal to the Store's, and saves what they type (REL-14 to REL-20). */
export const createDocSession = (ports: DocPorts): DocSession => {
  const run = begin(ports);
  return {
    watch: (listen) => {
      run.listeners.add(listen);
      listen(bodyOf(run), { ...run.status });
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
      run.unwatch();
      run.outbox.close();
      run.listeners.clear();
    },
  };
};
