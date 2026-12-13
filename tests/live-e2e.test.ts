import { connect, type LiveHandle } from "@agentpages/client";
import { type StoreLink, serve } from "@agentpages/host";
import { type HostRequest, PROTOCOL_VERSION } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { counter, LOOKING, type ManualTimers, manualTimers, ROOM } from "./support/bridge.ts";
import { inTurn } from "./support/client.ts";
import { settle } from "./support/host.ts";
import { createLine, type Line, wire } from "./support/line.ts";
import { ADVERTISED, ALICE, callEach, share, uuid, world, type World } from "./support/store.ts";
import { bytesOf, editing, linesIn, LIVE_PAGE, reading } from "./support/texts.ts";

interface Person {
  live: LiveHandle;
  /** The letters the person sees, by id, as a follower that only merges what it is told keeps them. */
  seen: Map<string, string>;
}

interface Meeting {
  target: World;
  timers: ManualTimers;
  /** The way to the Store. */
  line: Line;
  url: string;
  /** How long the Store may hold a request. */
  maxWaitMs: number;
  /** What the hosts asked, oldest first. */
  asked: HostRequest[];
}

/** A page with a live document. Over a line the Store answers one request at a time, so it can hold none. */
const opened = async (): Promise<Meeting> => {
  const target = world();
  await callEach(target, LIVE_PAGE);
  return { target, timers: manualTimers(), line: createLine(), url: await share(target), maxWaitMs: 0, asked: [] };
};

/** The same page, of a Store that answers many at once and holds the requests that may wait. */
const openedWide = async (): Promise<Meeting> => ({ ...(await opened()), line: { ask: (request) => request(), quiet: settle }, maxWaitMs: ADVERTISED.limits.maxWaitMs });

const lay = (seen: Map<string, string>, bytes: Uint8Array): void => {
  linesIn(bytes).forEach((line) => {
    const [id = "", letter = ""] = line.split("=");
    seen.set(id, letter);
  });
};

/** A person who opens the page: a view in a host, both over the Store of the meeting. */
const joins = async ({ target, timers, line, url, maxWaitMs, asked }: Meeting, key: number): Promise<Person> => {
  const [near, far] = wire();
  const principal = { kind: "viewer", subject: `viewer-${key}` } as const;
  const link: StoreLink = {
    host: (request) => {
      asked.push(request);
      return line.ask(() => target.host({ ...request, principal }));
    },
    view: (request) => line.ask(() => target.view({ ...request, principal })),
  };
  const capability = { version: PROTOCOL_VERSION, ...ADVERTISED, limits: { ...ADVERTISED.limits, maxWaitMs } };
  serve({ url, viewId: uuid(700 + key), version: 1, capability, access: "write", link, on: () => {} }, { port: far, timers, now: timers.now, sight: LOOKING, places: ROOM, random: () => 0, id: counter(`host-${key}-`) });
  const opIds = counter();
  const { state } = await connect({ port: near, timers, clock: { now: () => 0 }, random: () => 0, opId: () => uuid(1000 * key + opIds()), report: () => {} });
  if (state === undefined) throw new Error("The client has no state.");
  const [live, seen] = [state.live({ collection: "texts", id: "a" }), new Map<string, string>()];
  live.follow({
    reset: (bytes) => {
      seen.clear();
      if (bytes !== null) lay(seen, bytes);
    },
    merge: (bytes) => {
      lay(seen, bytes);
    },
    current: () => {},
  });
  return { live, seen };
};

/** Lets everything on its way arrive. */
const rest = ({ timers, line }: Meeting): Promise<unknown> =>
  inTurn([1, 2, 3, 4], async () => {
    await line.quiet();
    timers.advance(1000);
    await line.quiet();
  });

const textOf = ({ seen }: Person): string => {
  const lines = [...seen].map(([id, letter]) => `${id}=${letter}`);
  lines.sort();
  return lines.map((line) => line.slice(-1)).join("");
};

test("[LIVE-3] [LIVE-7] [STATE-21] two people and an agent write one live document at once, and everyone ends with all of it", async () => {
  const meeting = await opened();
  const people = [await joins(meeting, 1), await joins(meeting, 2)];
  await rest(meeting);
  const sent = people.map(({ live }, key) => live.merge(bytesOf(`${key}=${"h(".charAt(key)}`)));
  const edited = meeting.line.ask(() => meeting.target.edit({ input: editing(50, "!"), principal: ALICE }));
  await rest(meeting);
  const late = await joins(meeting, 3);
  await rest(meeting);
  const answer = await meeting.target.read({ input: reading(), principal: ALICE });

  expect([...(await Promise.all(sent)).map(({ ok }) => ok), (await edited).kind]).toStrictEqual([true, true, "result"]);
  expect([...people, late].map(textOf)).toStrictEqual(["h)(!", "h)(!", "h)(!"]);
  expect(answer).toMatchObject({ kind: "result", result: { answer: "h)(!", revision: 3 } });
});

test("[LIVE-7] [HOST-14] [STATE-21] what a person writes in a live document is in another's view without a wait for the next request", async () => {
  const meeting = await openedWide();
  const [ann, ben] = [await joins(meeting, 1), await joins(meeting, 2)];
  await expect.poll(() => {
    meeting.timers.advance(0);
    return meeting.asked.slice(-2).map(({ input }) => input);
  }).toMatchObject([{ waitMs: meeting.maxWaitMs }, { waitMs: meeting.maxWaitMs }]);
  const sent = await ann.live.merge(bytesOf("1=h"));
  await expect.poll(() => textOf(ben)).toBe("h");
  const edited = await meeting.target.edit({ input: editing(50, "!"), principal: ALICE });
  await expect.poll(() => {
    meeting.timers.advance(0);
    return [ann, ben].map(textOf);
  }).toStrictEqual(["h!", "h!"]);

  expect([sent.ok, edited.kind]).toStrictEqual([true, "result"]);
});
