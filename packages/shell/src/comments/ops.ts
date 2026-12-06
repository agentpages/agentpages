import type { ShellPorts } from "../types.js";

interface Op {
  opId: string;
  firstSent: number;
}

/** The ids of the changes whose outcome the shell does not know, by what they change. */
export interface Ops {
  /** The id to send a change with, the same until it succeeded. Nothing, once, when the Store may have forgotten it. */
  take: (change: string) => string | undefined;
  succeeded: (change: string) => void;
}

export const createOps = ({ id, now, capability }: ShellPorts): Ops => {
  const ops = new Map<string, Op>();
  const retentionMs = capability.limits.opRetentionSeconds * 1000;
  return {
    take: (change) => {
      const op = ops.get(change) ?? { opId: id(), firstSent: now() };
      const forgotten = now() - op.firstSent > retentionMs;
      if (forgotten) ops.delete(change);
      else ops.set(change, op);
      return forgotten ? undefined : op.opId;
    },
    succeeded: (change) => {
      ops.delete(change);
    },
  };
};
