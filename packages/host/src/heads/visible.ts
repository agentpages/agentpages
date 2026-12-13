import type { Cancel } from "@agentpages/protocol";
import { type Chain, createChain } from "../chain.js";
import type { HostPorts } from "../types.js";

export interface Showing {
  begin: (chain: Chain) => void;
  /** Called before anything else with whether the viewer can see the page. */
  seen: (isSeen: boolean) => void;
}

/** Runs `begin` with a chain of its own each time the viewer can see the page, now included, and stops the chain when they no longer can. Nothing runs once it is cancelled. */
export const whileVisible = ({ sight, timers }: Pick<HostPorts, "sight" | "timers">, { begin, seen }: Showing): Cancel => {
  const state = { chain: createChain(timers) };
  const turn = (): void => {
    state.chain.stop();
    const isSeen = sight.isVisible();
    seen(isSeen);
    if (!isSeen) return;
    state.chain = createChain(timers);
    begin(state.chain);
  };
  const unwatch = sight.watch(turn);
  turn();
  return () => {
    unwatch();
    state.chain.stop();
  };
};
