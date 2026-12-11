import type { Named, Settled } from "@agentpages/protocol";

/** Why the Store refuses a request. */
export type Refusal = Named<{
  message: string;
  /** The op of a commit that is to blame. */
  opIndex?: number;
}>;

/** The picture that goes beside a result. */
type Image = Pick<Extract<Settled, { kind: "result" }>, "image">;

/** A value, or why the Store refuses the request. */
export type Outcome<T> = ({ ok: true; value: T } & Image) | { ok: false; refusal: Refusal };

export const ok = <T>(value: T): { ok: true; value: T } => ({ ok: true, value });

export const refuse = (refusal: Refusal): Outcome<never> => ({ ok: false, refusal });
