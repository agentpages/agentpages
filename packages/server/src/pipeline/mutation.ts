import type { Agent, Principal } from "../access/principal.js";
import type { Key, Tx } from "@agentpages/storage";
import { fingerprint } from "./digest.js";
import { handle, type Inside } from "./handle.js";
import { keep } from "./kept.js";
import { segment } from "./keys.js";
import type { CheckedRequest, Context, FindTarget, Handler, Schemas, Spec, TargetLookup } from "./operation.js";
import { ok, type Outcome, refuse } from "./outcome.js";
import { reading, settle } from "./query.js";
import { parsed, recordOf } from "./records.js";

/** Where a page or type keeps the requests it remembers. */
export interface Remembered {
  /** What the key of every such request starts with. */
  prefix: Key;
  /** The lock of the page or type. */
  lock: Key;
}

/** A repeat of a request, with what the record of the request kept. */
interface First<P, T, Who extends Principal> {
  kept: Record<string, unknown>;
  context: Context<P, T, Who>;
}

/** What a change keeps of its first result, and how a repeat gets that result again. */
export interface Memory<P, T, R, Who extends Principal = Agent> {
  /** What the record of the request holds beside its params and its time. */
  kept: (result: R) => Record<string, unknown>;
  /** The first result, from what was kept and from what the Store holds now. */
  recalled: (tx: Tx, first: First<P, T, Who>) => Promise<R>;
}

export interface Mutation<P, T, R, Who extends Principal = Agent> extends Spec<P, T, R, Who> {
  remembers: (params: P, target: T) => Remembered;
  /** Without it the record holds the whole result. A change whose results grow with what it changes keeps less. */
  memory?: Memory<P, T, R, Who>;
}

interface Remembering {
  key: Key;
  lock: Key;
  record: Record<string, unknown> & { paramsHash: string; at: string };
}

const whole = <P, T, R, Who extends Principal>({ result }: Schemas<P, R>): Memory<P, T, R, Who> => ({
  kept: (first) => ({ result: first }),
  recalled: (_, { kept }) => Promise.resolve(parsed(result, kept.result)),
});

/** Saves the record of a request, with a note of when. */
const remember = (tx: Tx, { key, lock, record }: Remembering): void => {
  tx.put(key, record);
  keep(tx, { kind: "op", at: record.at, row: key, lock });
};

const reused = (): Promise<Outcome<never>> =>
  Promise.resolve(refuse({ error: "InvalidParams", message: `opId: you used this one for a call with other input, and nothing was done now. For a new change choose a new opId, such as ${crypto.randomUUID()}. Send an old one again only with the very same input, to repeat a call that got no answer.` }));

/** Whose requests a record of an `opId` belongs to, and who writes to a live document. All anonymous viewers are one caller, named after their kind. */
export const callerOf = ({ kind, subject }: { kind: string; subject?: string }): string => `${kind}/${segment(subject ?? kind)}`;

/** A request on what it names, with where it is remembered, and what the first one with its `opId` came to. */
interface Asked<P, T, M, Who extends Principal> {
  context: Context<P, T, Who>;
  remembering: Omit<Remembering, "record"> & { paramsHash: string };
  /** The first result, for a repeat of the request. */
  first?: { result: M };
  /** Whether the `opId` was used for other params. */
  isReused: boolean;
}

const askedIn =
  <P extends { opId: string }, T, M, Who extends Principal>(memory: Memory<P, T, M, Who>, change: { remembers: (params: P, target: T) => Remembered }) =>
  (place: TargetLookup<P, T, Who>) =>
  async (request: CheckedRequest<P, Who>, tx: Tx): Promise<Outcome<Asked<P, T, M, Who>>> => {
    const { method, params, principal } = request;
    const found = await place.find(request, tx);
    if (!found.ok) return found;
    const context = { ...request, target: found.value };
    const { prefix, lock } = change.remembers(params, found.value);
    const key = `${prefix}${callerOf(principal)}/${params.opId}`;
    const paramsHash = await fingerprint([method, params]);
    const stored = await tx.get(key);
    const kept = stored && recordOf(stored);
    const asked = { context, remembering: { key, lock, paramsHash } };
    if (kept?.paramsHash !== paramsHash) return ok({ ...asked, isReused: kept !== undefined });
    return ok({ ...asked, first: { result: await memory.recalled(tx, { kept, context }) }, isReused: false });
  };

/** What to answer a repeat with, and what to do for a request that comes for the first time. */
interface Turns<P, T, M, Answered, Who extends Principal> {
  again: (first: M) => Answered;
  act: (asked: Asked<P, T, M, Who>, tx: Tx) => Promise<Outcome<Answered>>;
}

const unlessRepeated =
  <P extends { opId: string }, T, M, Who extends Principal>(memory: Memory<P, T, M, Who>, change: { remembers: (params: P, target: T) => Remembered }) =>
  <Answered>({ again, act }: Turns<P, T, M, Answered, Who>): Inside<P, T, Answered, Who> =>
  (place) =>
  async (request, tx) => {
    const asked = await askedIn(memory, change)(place)(request, tx);
    if (!asked.ok) return asked;
    const { first } = asked.value;
    return first === undefined ? act(asked.value, tx) : ok(again(first.result));
  };

/**
 * A request and its `opId` are saved in one transaction, and only a success is saved. The record is looked for once
 * the target exists and the caller has access. A repeat with the same params gets the first result again, before the
 * limits, as the memory of the change recalls it. An `opId` that was used for other params is refused after them.
 */
export interface StagedMutation<P, T, M, R, Who extends Principal = Agent> extends Spec<P, T, M, Who> {
  remembers: (params: P, target: T) => Remembered;
  memory: Memory<P, T, M, Who>;
  answer: (made: M) => R;
}

const once = <P extends { opId: string }, T, M, Who extends Principal>(
  memory: Memory<P, T, M, Who>,
  change: Spec<P, T, M, Who> & { remembers: (params: P, target: T) => Remembered },
): Inside<P, T, M, Who> =>
  unlessRepeated(memory, change)({
    again: (first) => first,
    act: async ({ context, isReused, remembering: { paramsHash, ...where } }, tx) => {
      const outcome = await settle({ ...change, run: isReused ? reused : change.run })(context, tx);
      if (outcome.ok) remember(tx, { ...where, record: { ...memory.kept(outcome.value), paramsHash, at: context.at } });
      return outcome;
    },
  });

const withOpId =
  <P extends { opId: string }, T, Who extends Principal>(target: FindTarget<P, T, Who>): FindTarget<P, T, Who> =>
  (params, deps) => {
    const place = target(params, deps);
    return place && { ...place, names: { opId: params.opId, ...place.names } };
  };

/** An operation that changes something, and so happens once however often its request arrives. */
export const mutation = <P extends { opId: string }, T, R, Who extends Principal = Agent>(
  schemas: Schemas<P, R>,
  change: Mutation<P, T, R, Who>,
): Handler<P, R, Who> => ({
  schemas,
  answer: (call) => handle({ schemas, spec: { ...change, target: withOpId(change.target) }, inside: once(change.memory ?? whole(schemas), change), changes: true }, call),
});

/** A mutation whose transaction produces more than the answer it sends back, such as whether it made a commit. */
export const stagedMutation = <P extends { opId: string }, T, M, R, Who extends Principal = Agent>(
  schemas: Schemas<P, R>,
  change: StagedMutation<P, T, M, R, Who>,
): Handler<P, R, Who> => ({
  schemas,
  answer: (call) =>
    handle(
      {
        schemas,
        spec: { ...change, target: withOpId(change.target) },
        inside: once(change.memory, change),
        after: (made) => Promise.resolve(ok(change.answer(made))),
        changes: true,
      },
      call,
    ),
});

/** The first result of a repeat, or what a request found. */
type Begun<R, Found> = { first: R } | { found: Found };

interface SlowMutation<P, T, Found, Made, R, Who extends Principal> extends Omit<Mutation<P, T, R, Who>, "run" | "limits" | "created"> {
  begin: (context: Context<P, T, Who>, tx: Tx) => Promise<Outcome<Found>>;
  /** Makes what to save, from what `begin` found. It holds no lock. `again` begins anew. */
  make: (found: Found, again: () => Promise<Outcome<Found>>) => Promise<Outcome<Made>>;
  /** Saves what was made, in a transaction of its own. */
  save: (asked: { context: Context<P, T, Who>; made: Made }, tx: Tx) => Promise<Outcome<R>>;
}

const beginning = <P extends { opId: string }, T, Found, Made, R, Who extends Principal>(
  memory: Memory<P, T, R, Who>,
  change: SlowMutation<P, T, Found, Made, R, Who>,
): Inside<P, T, Begun<R, Found>, Who> =>
  unlessRepeated(memory, change)<Begun<R, Found>>({
    again: (first) => ({ first }),
    act: async ({ context, isReused }, tx) => {
      const begun = await (isReused ? reused() : change.begin(context, tx));
      return begun.ok ? ok({ found: begun.value }) : begun;
    },
  });

/**
 * An operation that changes something with what takes longer to make than a transaction may. A repeat that comes
 * meanwhile makes it too, and gets the result of the one that saved it first.
 */
export const slowMutation = <P extends { opId: string }, T, Found, Made, R, Who extends Principal = Agent>(
  schemas: Schemas<P, R>,
  change: SlowMutation<P, T, Found, Made, R, Who>,
): Handler<P, R, Who> => {
  const memory = change.memory ?? whole(schemas);
  return {
    schemas,
    answer: (call) =>
      handle<P, T, Begun<R, Found>, Who>(
        {
          schemas,
          spec: { target: withOpId(change.target) },
          inside: beginning(memory, change),
          after: async (begun, within) => {
            if ("first" in begun) return ok(begun.first);
            const made = await change.make(begun.found, () => within(reading({ ...change, run: change.begin })));
            return made.ok ? within(once(memory, { ...change, run: (context, tx) => change.save({ context, made: made.value }, tx) })) : made;
          },
        },
        call,
      ),
  };
};
