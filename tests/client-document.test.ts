import type { LiveHandle } from "@agentpages/client";
import type { Commit, Document, HostCapability } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { answerNothing, accepted, AT, change, COMMIT, commitOf, COMMITS, doc, failed, LIST, restAfterEnd, SILENT, SYNC_MS, type WithState, withState } from "./support/client.ts";
import { committed } from "./support/follow.ts";
import { base64Of, bytesOf, linesIn } from "./support/texts.ts";
import { uuid } from "./support/store.ts";

const GET = "agentpages/state/get";
const HISTORY = "agentpages/state/history";

const TEXT = { collection: "texts", id: "a" };
const TEXT_PARAMS = { scope: "page", ...TEXT };

interface Reading extends WithState {
  live: LiveHandle;
  /** What the follower was told, in order: the lines of a state or of an update, or whether the copy is current. */
  told: unknown[];
  stop: () => void;
}

const reading = async (capability?: HostCapability): Promise<Reading> => {
  const made = await withState(capability);
  const told: unknown[] = [];
  const live = made.state.live(TEXT);
  const stop = live.follow({
    reset: (state) => {
      told.push(["reset", state && linesIn(state)]);
    },
    merge: (update) => {
      told.push(["merge", linesIn(update)]);
    },
    current: (current) => {
      told.push(["current", current]);
    },
  });
  return { ...made, live, told, stop };
};

/** A live document as `get` answers it at a revision. */
const gotten = (revision: number): { document: Document; state: string } => ({ document: { ...doc("texts/a", revision), data: {} }, state: base64Of("1=h") });

/** The change of a merge of one line. */
const merged = (revision: number, line: string): Commit["changes"][number] => ({ ...change("texts/a", revision), update: base64Of(line) });

/** The change of a delete. */
const gone = (revision: number): Commit["changes"][number] => ({ ...TEXT, revision, document: null });

/** A view that follows a live document, which it read at `seq` 5 and revision 2. */
const followed = async (capability?: HostCapability): Promise<Reading> => {
  const made = await reading(capability);
  await made.host.answer(LIST, { documents: [], seq: 5 });
  await made.host.answer(GET, gotten(2));
  await made.host.answer(COMMITS, { commits: [], seq: 5 });
  await made.host.unread();
  made.told.length = 0;
  return made;
};

test("[LIVE-14] a view that follows a live document lists its collection, gets it, and merges each later update once, in order", async () => {
  const { host, told } = await reading();
  const listed = await host.answer(LIST, { documents: [doc("texts/b", 9)], seq: 5, nextCursor: "b" });
  const got = await host.answer(GET, gotten(2));
  const before = await host.next();
  const read = [...told];
  const commits = [commitOf(6, [merged(2, "1=h"), merged(1, "0=x")]), commitOf(7, [merged(3, "2=i"), { ...merged(1, "9=x"), id: "b" }]), commitOf(8, [merged(4, "3=!")])];
  await host.reply(before, { result: { commits, seq: 8 } });

  expect([listed.params, got.params, before.params]).toStrictEqual([{ scope: "page", collection: "texts", limit: 1 }, TEXT_PARAMS, { scope: "page", since: 5 }]);
  expect(read).toStrictEqual([["reset", ["1=h"]]]);
  expect(await host.unread()).toStrictEqual([]);
  expect(told).toStrictEqual([...read, ["merge", ["2=i"]], ["merge", ["3=!"]], ["current", true]]);
});

test("[LIVE-14] a view is told of a live document that does not exist, and merges the update of a delete", async () => {
  const made = await reading();
  const { host, told, reported } = made;
  await answerNothing(host);
  await committed(made, { scope: "page", commit: commitOf(1, [merged(1, "1=h")]) });
  await committed(made, { scope: "page", commit: commitOf(2, [{ ...gone(2), update: base64Of("1=") }, gone(3)]) });
  await host.unread();

  expect(told).toStrictEqual([["reset", null], ["current", true], ["merge", ["1=h"]], ["merge", ["1="]]]);
  expect(reported).toStrictEqual([]);
});

test("[LIVE-14] [REL-16] on ResyncRequired a view reads the live document again", async () => {
  const { host, told, timers } = await followed(SILENT);
  timers.advance(SYNC_MS);
  await host.refuse(COMMITS, failed("ResyncRequired"));
  await host.answer(LIST, { documents: [], seq: 90 });
  await host.answer(GET, gotten(40));
  const after = await host.answer(COMMITS, { commits: [commitOf(91, [merged(40, "7=x"), gone(41)])], seq: 91 });
  await host.unread();

  expect(after.params).toStrictEqual({ scope: "page", since: 90 });
  expect(told).toStrictEqual([["reset", ["1=h"]], ["current", true]]);
});

test.each([[[], LIST], [[LIST], GET]])("[LIVE-14] after %s, a view whose %s of a live document fails is not current, and reads it at the next sync", async (answered, refused) => {
  const { host, told, timers } = await reading();
  await Promise.all(answered.map((method) => host.answer(method, { documents: [], seq: 5 })));
  await host.refuse(refused, failed("NotFound"));
  await host.unread();
  const before = [...told];
  timers.advance(SYNC_MS);
  await host.answer(LIST, { documents: [], seq: 5 });
  await host.answer(GET, gotten(2));
  await host.unread();

  expect(before).toStrictEqual([["current", false]]);
  expect(told).toStrictEqual([...before, ["reset", ["1=h"]]]);
});

test("[REL-18] an update goes out as a commit behind the ones before it, and comes back to the follower as the Store saved it", async () => {
  const { host, live, state, told } = await followed();
  const first = state.commit({ scope: "page", ops: [] });
  const second = live.merge(bytesOf("2=i"));
  await host.answer(COMMIT, { commit: commitOf(6) });
  const sent = await host.answer(COMMIT, { commit: commitOf(7, [merged(3, "2=i, repaired")]) });
  await host.unread();

  expect(sent.params).toStrictEqual({ scope: "page", opId: uuid(2), ops: [{ op: "merge", ...TEXT, update: base64Of("2=i") }] });
  expect([await first, (await second).ok]).toStrictEqual([accepted(6)[0], true]);
  expect(told).toStrictEqual([["merge", ["2=i, repaired"]]]);
});

test("[LIVE-14] a follower of a live document that stops, or whose view is torn down, is told nothing more of it", async () => {
  const stopped = await followed();
  stopped.stop();
  await committed(stopped, { scope: "page", commit: commitOf(6, [merged(3, "2=i")]) });
  const torn = await followed();
  await torn.host.ask("ui/resource-teardown", { reason: "closed" });
  await restAfterEnd(torn);

  expect([stopped.told, torn.told]).toStrictEqual([[], [["current", false]]]);
});

test("[LIVE-1] [LIVE-11] a view reads the history of a live document, and the state a revision left it in", async () => {
  const { host, live } = await followed();
  const revision = { revision: 2, at: AT, by: { kind: "agent" }, deleted: false };
  const listing = live.history({ limit: 1 });
  const asked = await host.answer(HISTORY, { revisions: [revision], nextCursor: "2" });
  const looking = live.at(1);
  const got = await host.answer(GET, gotten(1));
  const missing = live.at(9);
  await host.refuse(GET, failed("NotFound"));

  expect([asked.params, got.params]).toStrictEqual([{ ...TEXT_PARAMS, limit: 1 }, { ...TEXT_PARAMS, revision: 1 }]);
  expect(await listing).toStrictEqual({ ok: true, value: { revisions: [revision], nextCursor: "2" } });
  expect(await looking).toStrictEqual({ ok: true, value: bytesOf("1=h") });
  expect(await missing).toMatchObject({ ok: false, fault: { kind: "failure", failure: { error: "NotFound" } } });
});
