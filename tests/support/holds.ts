import { type Answer, type Heads, type HeadsParams, HOST_OPERATION_SCHEMAS } from "@agentpages/protocol";
import type { Visitor } from "@agentpages/server";
import type { Wake } from "@agentpages/storage";
import { settle } from "./host.ts";
import { ADVERTISED, HOST_REQUEST, resultOf, type World } from "./store.ts";

export const ANYONE: Visitor = { kind: "anonymous" };

export const VIEWER: Visitor = { kind: "viewer", subject: "bob" };

/** As long as a Store of a test holds a request. */
export const LONGEST: number = ADVERTISED.limits.maxWaitMs;

interface Asking extends HeadsParams {
  principal?: Visitor;
  signal?: AbortSignal;
}

/** A request for the heads of a page, and whether it was answered so far. */
export interface Waiting {
  answer: Promise<Answer>;
  isAnswered: () => Promise<boolean>;
}

/** Asks for the heads of the page at `url`. */
export const askHeads = (target: World, { principal = ANYONE, signal, ...input }: Asking): Waiting => {
  const state = { isAnswered: false };
  const answer = target.host({ operation: "pages_heads", input, principal, requestId: HOST_REQUEST, ...(signal && { signal }) });
  void answer.finally(() => {
    state.isAnswered = true;
  });
  return {
    answer,
    isAnswered: async () => {
      await settle();
      return state.isAnswered;
    },
  };
};

export const headsIn = (answer: Answer): Heads => resultOf(HOST_OPERATION_SCHEMAS.pages_heads.result, answer);

/** Asks for the heads of the page at `url` with the heads it is at, as a host does that saw them. */
export const waiting = async (target: World, { waitMs = LONGEST, ...asking }: Asking): Promise<Waiting & { before: Heads }> => {
  const before = headsIn(await askHeads(target, asking).answer);
  const held = askHeads(target, { ...asking, after: before, waitMs });
  await settle();
  return { before, ...held };
};

/** A Wake that no one hears. */
export const DEAF: Wake = { wake: () => Promise.resolve(), watch: () => Promise.resolve(() => {}) };

/** Whether each of some requests is held. */
export const areHeld = async (asked: { isAnswered: () => Promise<boolean> }[]): Promise<boolean[]> => (await Promise.all(asked.map(({ isAnswered }) => isAnswered()))).map((isAnswered) => !isAnswered);
