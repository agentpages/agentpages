import { createDocSession, type DocStatus } from "@agentpages/doc";
import { expect, test } from "vitest";
import type { CallResult } from "@agentpages/client";
import type { Commit } from "@agentpages/protocol";
import type * as Y from "yjs";
import { type ManualTimers, manualTimers } from "./support/bridge.ts";
import { accepted, fakeLive } from "./support/fake-live.ts";

const MOST = 2000;

test("[REL-15] [REL-21] a document that was not read yet is not current, and has nothing unsaved", () => {
  const session = createDocSession({ state: fakeLive(MOST).state, timers: manualTimers(), access: "write" }, "main");
  const seen: unknown[] = [];
  session.watch((...told) => { seen.push(told); });

  expect(seen).toStrictEqual([[null, { saved: true, current: false, readOnly: false, notices: [] }]]);
});

test("[REL-21] a session that is closed watches its saves no more", () => {
  const { state, watching } = fakeLive(MOST);
  const session = createDocSession({ state, timers: manualTimers(), access: "write" }, "main");
  const open = watching();
  session.close();

  expect([open, watching()]).toStrictEqual([1, 0]);
});

const repaired = (notices: string[]): CallResult<Commit> => ({ ok: true, value: { seq: 1, at: "2026-01-01T00:00:00Z", by: { kind: "agent" }, opId: "op", changes: [{ collection: "body", id: "main", revision: 1, document: null, notices }] } });

/** A session that read an empty document, the notices it was told last, and a way to have a save answered. */
const saving = (): { timers: ManualTimers; shown: () => readonly string[] | undefined; saved: (outcome: CallResult<Commit>) => Promise<void>; close: () => void } => {
  const [live, timers] = [fakeLive(MOST), manualTimers()];
  const session = createDocSession({ state: live.state, timers, access: "write" }, "main");
  live.followers[0]?.reset(null);
  const [told, bodies]: [DocStatus[], (Y.Text | null)[]] = [[], []];
  session.watch((body, status) => {
    told.push(status);
    bodies.push(body);
  });
  const saved = async (outcome: CallResult<Commit>): Promise<void> => {
    bodies[0]?.insert(0, "a");
    timers.advance(250);
    await live.sent.at(-1)?.answer(outcome);
  };
  return { timers, shown: () => told.at(-1)?.notices, saved, close: () => { session.close(); } };
};

test("[LIVE-8] what the Store repaired of a save is shown for ten seconds after the last repair", async () => {
  const { timers, shown, saved } = saving();
  await saved(repaired(["first"]));
  timers.advance(5000);
  await saved(repaired(["second"]));
  timers.advance(5000);
  const later = shown();
  timers.advance(5000);

  expect([later, shown()]).toStrictEqual([["second"], []]);
});

test("[LIVE-8] a save that the Store did not repair starts no wait, nor does a closed session keep one", async () => {
  const { timers, saved, close } = saving();
  await saved(accepted);
  const unrepaired = timers.waiting();
  await saved(repaired(["one"]));
  close();

  expect([unrepaired, timers.waiting()]).toStrictEqual([0, 0]);
});
