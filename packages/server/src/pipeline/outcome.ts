import type { Named, Settled } from "@agentpages/protocol";

/** Why the Store refuses a request. */
export type Refusal = Named<{
  message: string;
  /** The op of a commit that is to blame. */
  opIndex?: number;
  /** Which rule of a live document's model the request broke. */
  code?: string;
  /** What is there now. */
  current?: string;
  /** The guide of the page's type that teaches that rule. */
  topic?: string;
}>;

/** The picture that goes beside a result. */
type Image = Pick<Extract<Settled, { kind: "result" }>, "image">;

/** A value, or why the Store refuses the request. */
export type Outcome<T> = ({ ok: true; value: T; isQuiet?: true } & Image) | { ok: false; refusal: Refusal };

export const ok = <T>(value: T): { ok: true; value: T } => ({ ok: true, value });

/** A value that is not worth a log record: presence alone (REL-24). */
export const quietly = <T>(value: T): Outcome<T> => ({ ok: true, value, isQuiet: true });

export const refuse = (refusal: Refusal): Outcome<never> => ({ ok: false, refusal });
