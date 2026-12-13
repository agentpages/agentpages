import type { Answer, Cancel } from "@agentpages/protocol";
import type { Chain } from "../chain.js";
import type { Attendance } from "../presence/attendance.js";
import type { HostPorts, Serving } from "../types.js";
import { createFeed, type Feed, type Followed } from "./feed.js";
import { createPace } from "./pace.js";
import { type News, readAnswer } from "./step.js";
import { whileVisible } from "./visible.js";

interface Asked {
  answer: Answer;
  /** Whether this browser has the Store hold few enough requests. If not, the host asks no more than once a second. */
  hasPlace: boolean;
}

/** What a poll brings its news to. */
export interface Brought {
  view: Followed;
  attendance: Attendance;
}

/** Passes on what an answer brought. Returns how long after it last asked the host may ask again for that: for ever when it brought nothing. */
const passedOn = async ([read, chain]: [News | undefined, Chain], { feed, attendance }: { feed: Feed; attendance: Attendance }): Promise<number> => {
  if (read === undefined) {
    attendance.lost();
    return Infinity;
  }
  const gapMs = attendance.take(read.here);
  return (await feed.take(read.heads, chain)) ? 0 : gapMs;
};

/** Asks the Store for the heads of the page while the viewer can see it: at once, again at once after new ones, and later after a failure, until cancelled. */
export const startPoll = ([serving, ports]: [Serving, HostPorts], { view, attendance }: Brought): Cancel => {
  const { url, link, on, version, capability } = serving;
  const { syncIntervalMs: maxBackoffMs, maxWaitMs: waitMs } = capability.limits;
  const pace = createPace({ maxBackoffMs, random: ports.random });
  const feed = createFeed([serving, ports], view);
  const last: { gaveHeads?: boolean } = {};
  const asked = (chain: Chain): Promise<Asked> => {
    const after = last.gaveHeads === true ? feed.passed() : undefined;
    const send = async (hasPlace: boolean): Promise<Asked> => {
      const input = { url, ...(hasPlace && after && { after, waitMs }), ...attendance.asking() };
      return { answer: await link.host({ operation: "pages_heads", input, requestId: ports.id() }, chain.signal), hasPlace };
    };
    return after ? ports.places(send) : send(true);
  };
  const ask = async (chain: Chain): Promise<void> => {
    const askedAt = ports.now();
    const { answer, hasPlace } = await asked(chain);
    if (chain.stopped()) return;
    const tookMs = ports.now() - askedAt;
    const restMs = pace(answer, tookMs);
    const read = readAnswer(answer, version);
    if (read !== undefined && "event" in read) {
      stop();
      on(read.event);
      return;
    }
    last.gaveHeads = read !== undefined;
    const gapMs = await passedOn([read, chain], { feed, attendance });
    chain.after(hasPlace ? Math.min(restMs, Math.max(0, gapMs - tookMs)) : restMs, () => ask(chain));
  };
  const unwatch = whileVisible(ports, { begin: (chain) => void ask(chain), seen: attendance.seen });
  const stop = (): void => {
    unwatch();
    attendance.stop();
  };
  return stop;
};
