import type { Cancel } from "@agentpages/protocol";

/** Lets acts through, or keeps them waiting while anyone holds it. */
export interface ActGate {
  pass: (act: () => void) => void;
  hold: () => Cancel;
}

export const createGate = (): ActGate => {
  const holders = new Set<symbol>();
  let waiting: (() => void)[] = [];
  return {
    pass: (act) => {
      if (holders.size > 0) waiting.push(act);
      else act();
    },
    hold: () => {
      const holder = Symbol("holder");
      holders.add(holder);
      return () => {
        holders.delete(holder);
        if (holders.size > 0) return;
        const acts = waiting;
        waiting = [];
        acts.forEach((act) => {
          act();
        });
      };
    },
  };
};
