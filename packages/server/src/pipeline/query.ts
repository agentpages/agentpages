import type { Principal } from "../access/principal.js";
import type { Tx } from "@agentpages/storage";
import { handle, type Inside } from "./handle.js";
import type { Context, Handler, Schemas, Spec } from "./operation.js";
import { type Outcome, refuse } from "./outcome.js";

/** The last two steps of a request: its limits, then what it does. */
export const settle =
  <P, T, R, Who extends Principal>(spec: Spec<P, T, R, Who>) =>
  (context: Context<P, T, Who>, tx: Tx): Promise<Outcome<R>> => {
    const beyond = spec.limits?.(context.params, context.deps.capability);
    return beyond === undefined ? spec.run(context, tx) : Promise.resolve(refuse(beyond));
  };

/** Finds what a request names, and does what the request asks of it. */
export const reading =
  <P, T, R, Who extends Principal>(spec: Spec<P, T, R, Who>): Inside<P, T, R, Who> =>
  (place) =>
  async (request, tx) => {
    const found = await place.find(request, tx);
    return found.ok ? settle(spec)({ ...request, target: found.value }, tx) : found;
  };

/** An operation that changes nothing. */
export const query = <P, T, R, Who extends Principal = Principal>(
  schemas: Schemas<P, R>,
  spec: Spec<P, T, R, Who>,
): Handler<P, R, Who> => ({
  schemas,
  answer: (call) => handle({ schemas, spec, inside: reading(spec) }, call),
});

interface Slow<P, T, Found, R, Who extends Principal> extends Spec<P, T, Found, Who> {
  /** What the request comes to, from what the transaction found. It holds no lock. `again` runs the transaction anew. */
  after: (found: Found, again: () => Promise<Outcome<Found>>) => Promise<Outcome<R>>;
}

/** An operation that changes nothing, and that takes longer than a transaction may. */
export const slowQuery = <P, T, Found, R, Who extends Principal = Principal>(
  schemas: Schemas<P, R>,
  { after, ...spec }: Slow<P, T, Found, R, Who>,
): Handler<P, R, Who> => ({
  schemas,
  answer: (call) => handle({ schemas, spec, inside: reading(spec), after: (found, within) => after(found, () => within(reading(spec))) }, call),
});
