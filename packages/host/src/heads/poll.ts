import type { Answer, Cancel } from "@agentpages/protocol";
import type { Chain } from "../chain.js";
import type { HostPorts, Serving } from "../types.js";
import { createFeed, type Followed } from "./feed.js";
import { createPace } from "./pace.js";
import { readAnswer } from "./step.js";
import { whileVisible } from "./visible.js";

interface Asked {
  answer: Answer;
  /** Whether this browser has the Store hold few enough requests. If not, the host asks no more than once a second. */
  hasPlace: boolean;
}

/** Asks the Store for the heads of the page while the viewer can see it: at once, again at once after new ones, and later after a failure, until cancelled. */
export const startPoll = ([serving, ports]: [Serving, HostPorts], view: Followed): Cancel => {
  const { url, link, on, version, capability } = serving;
  const { syncIntervalMs: maxBackoffMs, maxWaitMs: waitMs } = capability.limits;
  const pace = createPace({ maxBackoffMs, random: ports.random });
  const feed = createFeed([serving, ports], view);
  const last: { gaveHeads?: boolean } = {};
  const asked = (chain: Chain): Promise<Asked> => {
    const after = last.gaveHeads === true ? feed.passed() : undefined;
    const send = async (hasPlace: boolean): Promise<Asked> => {
      const input = { url, ...(hasPlace && after && { after, waitMs }) };
      return { answer: await link.host({ operation: "pages_heads", input, requestId: ports.id() }, chain.signal), hasPlace };
    };
    return after ? ports.places(send) : send(true);
  };
  const ask = async (chain: Chain): Promise<void> => {
    const askedAt = ports.now();
    const { answer, hasPlace } = await asked(chain);
    if (chain.stopped()) return;
    const restMs = pace(answer, ports.now() - askedAt);
    const read = readAnswer(answer, version);
    if (read !== undefined && "event" in read) {
      stop();
      on(read.event);
      return;
    }
    last.gaveHeads = read !== undefined;
    const isNew = read !== undefined && (await feed.take(read.heads, chain));
    chain.after(isNew && hasPlace ? 0 : restMs, () => ask(chain));
  };
  const stop = whileVisible(ports, (chain) => void ask(chain));
  return stop;
};
