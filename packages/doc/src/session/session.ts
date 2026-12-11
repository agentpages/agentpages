import type { Outcome } from "@agentpages/client";
import { BODY, MAIN } from "@agentpages/prose";
import type { Cancel, Commit } from "@agentpages/protocol";
import * as Y from "yjs";
import { copyOf, STORE } from "./copy.js";
import { createGate } from "./gate.js";
import { createOutbox } from "./outbox.js";
import type { DocPorts, DocSession, DocStatus } from "./types.js";

/** What to do about a save that ended. */
type Verdict = "go on" | "start over" | "give up";

/** A save whose outcome is unknown, or that does not fit the document of the Store, may fit what the Store has now. */
const verdictOn = (outcome: Outcome<Commit>): Verdict => {
  if (outcome.ok) return "go on";
  const { fault } = outcome;
  const isMisfit = fault.kind === "failure" ? fault.failure.error === "InvalidParams" : fault.kind !== "closed";
  return isMisfit ? "start over" : "give up";
};

type Listen = Parameters<DocSession["watch"]>[0];

const once = (act: () => void): (() => void) => {
  let waits = false;
  return () => {
    if (waits) return;
    waits = true;
    queueMicrotask(() => {
      waits = false;
      act();
    });
  };
};

/** Keeps a person's copy of the document of a page equal to the Store's, and saves what they type (REL-14 to REL-20). */
export const createDocSession = ({ state, timers }: DocPorts): DocSession => {
  const live = state.live({ collection: BODY, id: MAIN });
  const status: DocStatus = { saved: true, current: false, readOnly: false };
  const [listeners, gate] = [new Set<Listen>(), createGate()];
  let body: Y.XmlFragment | null = null;
  let failures = 0;
  const tell = (): void => {
    status.saved = outbox.unsent().length === 0;
    listeners.forEach((listen) => {
      listen(body, { ...status });
    });
  };
  const tellSoon = once(tell);
  const outbox = createOutbox({
    merge: live.merge,
    timers,
    ended: (outcome) => {
      failures = outcome.ok ? 0 : failures + 1;
      const verdict = verdictOn(outcome);
      status.readOnly ||= verdict === "give up" || failures > 1;
      if (verdict === "start over" && !status.readOnly) follow();
      tell();
    },
  });
  const open = (stored: Uint8Array | null): void => {
    const copy = copyOf(stored, body === null ? undefined : { body, unsent: outbox.unsent() });
    body = copy.body;
    if (!status.readOnly) outbox.resume(copy.unsent);
    body.doc?.on("update", (update: Uint8Array, origin: unknown) => {
      if (origin === STORE || body !== copy.body) return;
      outbox.add(update);
      tellSoon();
    });
    tell();
  };
  let stop: Cancel = () => {};
  const follow = (): void => {
    stop();
    stop = live.follow({
      reset: (stored) => {
        gate.pass(() => {
          open(stored);
        });
      },
      merge: (update) => {
        gate.pass(() => {
          if (body?.doc) Y.applyUpdate(body.doc, update, STORE);
        });
      },
      current: (current) => {
        status.current = current;
        tell();
      },
    });
  };
  follow();
  return {
    watch: (listen) => {
      listeners.add(listen);
      listen(body, { ...status });
      return () => {
        listeners.delete(listen);
      };
    },
    hold: gate.hold,
    flush: outbox.send,
    close: () => {
      stop();
      outbox.close();
      listeners.clear();
    },
  };
};
