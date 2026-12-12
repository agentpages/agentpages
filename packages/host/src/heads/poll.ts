import type { Cancel } from "@agentpages/protocol";
import type { Chain } from "../chain.js";
import type { HostPorts, Serving } from "../types.js";
import { createFeed, type Followed } from "./feed.js";
import { createPace } from "./pace.js";
import { readAnswer } from "./step.js";
import { whileVisible } from "./visible.js";

/** Asks the Store for the heads of the page while the viewer can see it: at once, again at once after new ones, and later after a failure, until cancelled. */
export const startPoll = ([serving, ports]: [Serving, HostPorts], view: Followed): Cancel => {
  const { url, link, on, version, capability } = serving;
  const { syncIntervalMs: maxBackoffMs, maxWaitMs: waitMs } = capability.limits;
  const pace = createPace({ maxBackoffMs, random: ports.random });
  const feed = createFeed([serving, ports], view);
  const last = { gaveHeads: false };
  const ask = async (chain: Chain): Promise<void> => {
    const after = last.gaveHeads ? feed.passed() : undefined;
    const askedAt = ports.now();
    const input = { url, ...(after && { after, waitMs }) };
    const answer = await link.host({ operation: "pages_heads", input, requestId: ports.id() }, chain.signal);
    if (chain.stopped()) return;
    const restMs = pace(answer, ports.now() - askedAt);
    const read = readAnswer(answer, version);
    if (read?.kind === "end") {
      stop();
      on(read.event);
      return;
    }
    last.gaveHeads = read !== undefined;
    const isNew = read !== undefined && (await feed.take(read.heads, chain));
    chain.after(isNew ? 0 : restMs, () => ask(chain));
  };
  const stop = whileVisible(ports, (chain) => void ask(chain));
  return stop;
};
