import type { Reaction, Thread, Viewer } from "@agentpages/protocol";
import type { Principal } from "../access/principal.js";
import type { Page } from "../pages/records.js";
import { type Context, type Handler, ok, type Outcome, refuse } from "../pipeline/index.js";
import type { Arrival } from "../state/scope.js";
import { absentThread } from "./absent.js";
import { findThread, saveThread } from "./records.js";
import { commenting, entryOf } from "./write.js";

interface Naming {
  opId: string;
  threadId: string;
}

/** What a request makes of the thread it names. */
type Change<P> = (context: Context<P, Page>, thread: Thread) => Promise<Outcome<Thread>>;

/** An operation on a thread the page has. Section 5.4 of the spec: one it does not have is not found. */
const changing = <P extends Naming>(arrival: Arrival<P, Thread>, change: Change<P>): Handler<P, Thread, Principal> =>
  commenting(arrival, {
    thread: ({ threadId }) => threadId,
    run: async (context, tx) => {
      const found = await findThread(tx, { pageId: context.target.info.pageId, id: context.params.threadId });
      if (found === undefined) return absentThread(tx, { pageId: context.target.info.pageId, id: context.params.threadId });
      const changed = await change(context, found.thread);
      return changed.ok ? ok(saveThread(tx, { ...found, was: found.thread, thread: changed.value })) : changed;
    },
  });

/** Who waits for a thread after a change: the agent, when a viewer sent it and until the agent answers or it is resolved. */
const waiting = (thread: Thread, { sent, answered }: { sent: boolean; answered: boolean }): Thread => {
  const { to: _, ...rest } = thread;
  return sent || (thread.to === "agent" && !answered) ? { ...rest, to: "agent" } : rest;
};

/** Whether a viewer sends what they write to the agent. Only a host operation has `to`. */
export const isSent = (params: object): boolean => "to" in params && params.to === "agent";

/**
 * Section 5.4 of the spec: one more entry, on a thread that is open again. An `opId` that is an entry already is
 * decided before the limit, as section 2.1 orders the two.
 */
export const commentsReply = <P extends Naming & { body: string }>(arrival: Arrival<P, Thread>): Handler<P, Thread, Principal> =>
  changing(arrival, async (context, thread) => {
    const { maxThreadEntries } = context.deps.capability.limits;
    if (thread.entries.some(({ id }) => id === context.params.opId)) {
      return refuse({ error: "InvalidParams", message: `opId: this is already the id of an entry of the thread. For a new reply choose a new one, such as ${crypto.randomUUID()}.` });
    }
    if (thread.entries.length >= maxThreadEntries) {
      return refuse({ error: "LimitExceeded", message: `The thread is full: it has ${maxThreadEntries} entries, and no reply can be added. Answer on the page itself, or tell your person.` });
    }
    const entry = await entryOf(context);
    const reopened = { ...thread, status: "open" as const, entries: [...thread.entries, entry] };
    return ok(waiting(reopened, { sent: isSent(context.params), answered: entry.author === null }));
  });

export const commentsResolve = <P extends Naming>(arrival: Arrival<P, Thread>): Handler<P, Thread, Principal> =>
  changing(arrival, (_, thread) => Promise.resolve(ok(waiting({ ...thread, status: "resolved" }, { sent: false, answered: true }))));

export const commentsReopen = <P extends Naming>(arrival: Arrival<P, Thread>): Handler<P, Thread, Principal> =>
  changing(arrival, (_, thread) => Promise.resolve(ok({ ...thread, status: "open" })));

const isSame = (one: Viewer | null, other: Viewer | null): boolean => one?.id === other?.id;

/** The reactions with one more, or with that of the same person and emoji taken away. */
const toggled = (reactions: readonly Reaction[], { emoji, by }: { emoji: Reaction["emoji"]; by: Viewer | null }): Reaction[] => {
  const mine = reactions.find((reaction) => reaction.emoji === emoji);
  if (mine === undefined) return [...reactions, { emoji, by: [by] }];
  const others = mine.by.filter((one) => !isSame(one, by));
  const changed = others.length === mine.by.length ? [...others, by] : others;
  const kept = changed.length === 0 ? [] : [{ emoji, by: changed }];
  return reactions.flatMap((reaction) => (reaction === mine ? kept : [reaction]));
};

/** Section 5.4 of the spec: the caller's reaction to an entry, added or taken away. */
export const commentsReact = <P extends Naming & { entryId: string; emoji: Reaction["emoji"] }>(arrival: Arrival<P, Thread>): Handler<P, Thread, Principal> =>
  changing(arrival, async ({ params, principal, target, deps }, thread) => {
    if (!thread.entries.some(({ id }) => id === params.entryId)) return refuse({ error: "NotFound", message: "The thread has no entry with this entryId." });
    const by = await deps.actors.viewerOf({ principal, pageId: target.info.pageId });
    const entries = thread.entries.map((entry) => {
      if (entry.id !== params.entryId) return entry;
      const { reactions: _, ...rest } = entry;
      const reactions = toggled(entry.reactions ?? [], { emoji: params.emoji, by });
      return reactions.length === 0 ? rest : { ...rest, reactions };
    });
    return ok({ ...thread, entries });
  });
