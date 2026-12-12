import type { LiveHandle, CallResult } from "@agentpages/client";
import { BODY, MAIN } from "@agentpages/prose";
import type { Cancel, Commit } from "@agentpages/protocol";
import * as Y from "yjs";
import { type BodyCopy, copyOf, STORE } from "./copy.js";
import { createGate, type ActGate } from "./gate.js";
import { createOutbox, type Outbox } from "./outbox.js";
import type { DocPorts, DocSession, DocStatus } from "./types.js";

type Listen = Parameters<DocSession["watch"]>[0];

interface Run {
  live: LiveHandle;
  outbox: Outbox;
  gate: ActGate;
  listeners: Set<Listen>;
  status: DocStatus;
  body: Y.XmlFragment | null;
  /** The update of the last save, if it failed. */
  failed: Uint8Array | null;
  /** Whether the listeners are about to be told. */
  telling: boolean;
  /** The copy the person had when the document was deleted, until the Store has the document again from them or from someone else. */
  orphan: BodyCopy | undefined;
  stop: Cancel;
}

const tell = (run: Run): void => {
  run.status.saved = run.outbox.unsent().length === 0;
  run.listeners.forEach((listen) => {
    listen(run.body, { ...run.status });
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

/** Shows the document as the Store has it, with what the person has that the Store does not, as of a copy of theirs. */
const open = (run: Run, { stored, last }: { stored: Uint8Array | null; last: BodyCopy | undefined }): void => {
  const { body, unsent } = copyOf(stored, last);
  run.body = body;
  if (!run.status.readOnly) run.outbox.resume(unsent);
  body.doc?.on("update", (update: Uint8Array, origin: unknown) => {
    if (origin === STORE || run.body !== body || run.status.readOnly) return;
    run.outbox.add(update);
    tellSoon(run);
  });
  tell(run);
};

const copyNow = ({ body, outbox }: Run): BodyCopy | undefined => (body === null ? undefined : { body, unsent: outbox.unsent() });

/**
 * Merges what the Store has now. A document that was deleted and that the Store has again, without what the person has
 * not saved yet, is made anew from what they had before the delete: so that nothing they wrote is there twice.
 */
const merged = (run: Run, update: Uint8Array): void => {
  const { orphan } = run;
  run.orphan = undefined;
  if (orphan !== undefined && run.outbox.unsent().length > 0) open(run, { stored: update, last: orphan });
  else if (run.body?.doc) Y.applyUpdate(run.body.doc, update, STORE);
};

/** Shows the document as the Store has it now, and keeps the person's copy while the Store has none. */
const reopened = (run: Run, stored: Uint8Array | null): void => {
  const last = copyNow(run);
  run.orphan = stored === null ? last : undefined;
  open(run, { stored, last });
};

const follow = (run: Run): void => {
  run.stop();
  run.stop = run.live.follow({
    reset: (stored) => {
      run.gate.pass(() => {
        if (!run.status.readOnly || run.body === null) reopened(run, stored);
      });
    },
    merge: (update) => {
      run.gate.pass(() => {
        merged(run, update);
      });
    },
    current: (current) => {
      run.status.current = current;
      tell(run);
    },
  });
};

/** Whether a save that failed may fit the document as it is now: its outcome is unknown, or it fitted an older one. */
const isMisfit = (outcome: CallResult<Commit>): boolean => {
  if (outcome.ok) return false;
  const { fault } = outcome;
  return fault.kind === "failure" ? fault.failure.error === "InvalidParams" : fault.kind !== "closed";
};

const isSame = (one: Uint8Array | null, other: Uint8Array): boolean => one !== null && one.length === other.length && one.every((byte, at) => byte === other[at]);

/** A save that fails is tried again on the document as it is now, once: the same update that fails again never fits. */
const ended = (run: Run, [outcome, update]: [CallResult<Commit>, Uint8Array]): void => {
  run.status.readOnly ||= !outcome.ok && (isSame(run.failed, update) || !isMisfit(outcome));
  run.failed = outcome.ok ? null : update;
  if (!outcome.ok && !run.status.readOnly) follow(run);
  tell(run);
};

const begin = ({ state, timers, access }: DocPorts): Run => {
  const live = state.live({ collection: BODY, id: MAIN });
  const run: Run = {
    live,
    outbox: createOutbox({
      timers,
      merge: (update) => live.merge(update),
      ended: (outcome, update) => {
        ended(run, [outcome, update]);
      },
    }),
    gate: createGate(),
    listeners: new Set(),
    status: { saved: true, current: false, readOnly: access === "read" },
    body: null,
    failed: null,
    telling: false,
    orphan: undefined,
    stop: () => {},
  };
  follow(run);
  return run;
};

/** Keeps a person's copy of the document of a page equal to the Store's, and saves what they type (REL-14 to REL-20). */
export const createDocSession = (ports: DocPorts): DocSession => {
  const run = begin(ports);
  return {
    watch: (listen) => {
      run.listeners.add(listen);
      listen(run.body, { ...run.status });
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
      run.outbox.close();
      run.listeners.clear();
    },
  };
};
