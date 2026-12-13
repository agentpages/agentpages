import { type Heads, type HeadsParams, HOST_OPERATION_SCHEMAS, type Problem } from "@agentpages/protocol";
import type { Visitor } from "../access/principal.js";
import type { Hold } from "../holds/holds.js";
import { type Context, type Deps, type Handler, ok, type Outcome, slowQuery } from "../pipeline/index.js";
import { type PageStanding, standingAt } from "./standing.js";
import { linked } from "./target.js";

type Asked = Context<HeadsParams, PageStanding, Visitor>;

const tooLong = ({ waitMs = 0 }: HeadsParams, { limits: { maxWaitMs } }: Deps["capability"]): Problem | undefined =>
  waitMs > maxWaitMs ? { error: "LimitExceeded", message: `waitMs ${waitMs} is more than ${maxWaitMs}.` } : undefined;

const NUMBERS = ["version", "seq", "viewerSeq", "comments"] as const;

const isWhereItWas = ({ target: { heads }, params: { after } }: Asked): boolean => after !== undefined && NUMBERS.every((number) => heads[number] === after[number]);

/** A request of a render is not held: its picture waits until nothing is asked. */
const mayWait = (asked: Asked): boolean => asked.principal.kind !== "render" && isWhereItWas(asked);

/** Reads the heads each time the hold is stirred, until they are new or the hold is over. The first time is once a wake would be heard, so it misses no change. */
const firstNew = async (hold: Hold, read: () => Promise<Outcome<Asked>>): Promise<Outcome<Asked>> => {
  await hold.next();
  const isLast = hold.isOver();
  const found = await read();
  return isLast || !found.ok || !isWhereItWas(found.value) ? found : firstNew(hold, read);
};

/** Section 5.6 of the spec: the numbers a host compares to learn that a page, its state or its comments changed. */
export const pagesHeads: Handler<HeadsParams, Heads, Visitor> = slowQuery<HeadsParams, PageStanding, Asked, Heads, Visitor>(HOST_OPERATION_SCHEMAS.pages_heads, {
  target: linked(standingAt),
  limits: tooLong,
  run: (asked) => Promise.resolve(ok(asked)),
  after: async (asked, again) => {
    const { deps, target, params: { waitMs = 0 }, signal } = asked;
    if (waitMs === 0 || !mayWait(asked)) return ok(target.heads);
    const hold = deps.holds.open({ key: target.lock, waitMs, signal });
    const last = await firstNew(hold, again).finally(hold.end);
    return last.ok ? ok(last.value.target.heads) : last;
  },
});
