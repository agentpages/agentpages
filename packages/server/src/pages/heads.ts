import { type HeadsParams, type HeadsResult, HOST_OPERATION_SCHEMAS, type Problem } from "@agentpages/protocol";
import type { Visitor } from "../access/principal.js";
import type { Hold } from "../holds/holds.js";
import { type Context, type Deps, type Handler, ok, type Outcome, quietly, slowQuery } from "../pipeline/index.js";
import { type Company, companyOf } from "../presence/company.js";
import { type PageStanding, standingAt } from "./standing.js";
import { linked } from "./target.js";

type Asked = Context<HeadsParams, PageStanding, Visitor>;

const tooLong = ({ waitMs = 0 }: HeadsParams, { limits: { maxWaitMs } }: Deps["capability"]): Problem | undefined =>
  waitMs > maxWaitMs ? { error: "LimitExceeded", message: `waitMs ${waitMs} is more than ${maxWaitMs}.` } : undefined;

const NUMBERS = ["version", "seq", "viewerSeq", "comments"] as const;

const isWhereItWas = ({ target: { heads }, params: { after } }: Asked): boolean => after !== undefined && NUMBERS.every((number) => heads[number] === after[number]);

/** A request of a render is not held: its picture waits until nothing is asked. */
const mayWait = (asked: Asked): boolean => asked.principal.kind !== "render" && isWhereItWas(asked);

interface Waiting {
  hold: Hold;
  company?: Company | undefined;
  read: () => Promise<Outcome<Asked>>;
}

const hasNews = (company?: Company): boolean => company !== undefined && (company.isNew() || company.isOverdue());

/** Reads the heads each time the hold is stirred, until they or the company are new or the hold is over. The first time is once a wake would be heard, so it misses no change. */
const firstNew = async (waiting: Waiting): Promise<Outcome<Asked>> => {
  const { hold, company, read } = waiting;
  await hold.next();
  const isLast = hold.isOver();
  const found = await read();
  return isLast || !found.ok || !isWhereItWas(found.value) || hasNews(company) ? found : firstNew(waiting);
};

/** What the Store says once it has waited. News of the company alone leaves no log record. */
const answered = (found: Outcome<Asked>, company?: Company): Outcome<HeadsResult> => {
  if (!found.ok) return found;
  const result = { ...found.value.target.heads, ...company?.told() };
  return company?.isNew() === true && isWhereItWas(found.value) ? quietly(result) : ok(result);
};

const waited = async (asked: Asked, { company, read }: Omit<Waiting, "hold">): Promise<Outcome<HeadsResult>> => {
  const { deps, target, params: { waitMs = 0 }, signal } = asked;
  if (waitMs === 0 || !mayWait(asked)) return answered(ok(asked), company);
  const hold = deps.holds.open({ key: target.lock, waitMs, signal, watch: company?.watch });
  return answered(await firstNew({ hold, company, read }).finally(hold.end), company);
};

/** Section 5.6 of the spec: the numbers a host compares to learn that a page, its state or its comments changed. */
export const pagesHeads: Handler<HeadsParams, HeadsResult, Visitor> = slowQuery<HeadsParams, PageStanding, Asked, HeadsResult, Visitor>(HOST_OPERATION_SCHEMAS.pages_heads, {
  target: linked(standingAt),
  limits: tooLong,
  run: (asked) => Promise.resolve(ok(asked)),
  after: async (asked, again) => {
    const company = await companyOf(asked, asked.target.pageId);
    return waited(asked, { company, read: again }).finally(company?.leave);
  },
});
