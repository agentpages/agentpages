import { type Heads, HOST_OPERATION_SCHEMAS } from "@agentpages/protocol";
import type { Driver } from "../contract.js";
import { settled } from "../settled.js";
import { anonymous, type Cases, DELETE, deleting, LINK_READ, page, pageId, PRIVATE, PUBLISH, SET_ACCESS, sharing, times, viewer, type Visit } from "./kit.js";
import { COMMIT, committing, mine, type StateOp, toolsOf, touching, viewOf } from "./surface.js";
import { collected, hostOf, REPLY, replying, RESOLVE, resolving, saying, scene, START } from "./threads.js";

const HEADS: StateOp<Heads> = { name: "pages_heads", result: HOST_OPERATION_SCHEMAS.pages_heads.result };

/** Where a page stands, as its host learns it for a viewer. */
const headsFor = (driver: Driver, visit: Visit): Promise<Heads> => hostOf(driver, visit).ok(HEADS, {});

/** What `waited` gives once the Store has more to say than the heads it was asked after: it may answer any request early. */
const later = async (waited: () => Promise<Heads>, before: Heads): Promise<Heads> => {
  const heads = await waited();
  await settled();
  return heads.version === before.version ? later(waited, before) : heads;
};

/** Asks for the heads of a page again and again until its viewer may not read them, and gives the error. */
const refusal = async (asked: () => Promise<string>): Promise<string> => {
  const outcome = await asked();
  await settled();
  return outcome === "done" ? refusal(asked) : outcome;
};

export const HEADS_CASES: Cases = {
  "[HOST-7] the version moves with a publish, comments by 1 with every start, reply and resolve, also of a resolved thread, and neither with anything else": async (driver) => {
    const { alice, url, owner, bob } = await scene(driver);
    const [first, reply] = [saying(1), saying(2)];
    const answering = { ...reply, threadId: first.opId };
    const second = await alice.ok(PUBLISH, page(2, 0));
    const steps = [
      (): Promise<unknown> => bob.outcome(START, first),
      (): Promise<unknown> => owner.outcome(REPLY, answering),
      (): Promise<unknown> => bob.outcome(RESOLVE, resolving(first.opId)),
      (): Promise<unknown> => owner.outcome(RESOLVE, resolving(first.opId)),
      (): Promise<unknown> => owner.outcome(REPLY, answering),
      (): Promise<unknown> => owner.outcome(REPLY, replying(reply.opId, 3)),
      (): Promise<unknown> => hostOf(driver, viewer(1, second.url)).outcome(START, saying(4)),
      async (): Promise<unknown> => (await alice.ok(SET_ACCESS, sharing(1, LINK_READ))).access,
      async (): Promise<unknown> => (await alice.ok(PUBLISH, page(1, 1))).version,
    ];
    const before = await headsFor(driver, anonymous(url));
    const moved = await collected(steps, async (step) => [await step(), (await headsFor(driver, anonymous(url))).comments]);
    return {
      got: [before, moved, await headsFor(driver, viewer(2, url)), await headsFor(driver, viewer(1, second.url))],
      want: [
        { version: 1, seq: 0, comments: 0 },
        [["done", 1], ["done", 2], ["done", 3], ["done", 4], ["done", 4], ["NotFound", 4], ["done", 4], ["link-read", 4], [2, 4]],
        { version: 2, seq: 0, viewerSeq: 0, comments: 4 },
        { version: 1, seq: 0, viewerSeq: 0, comments: 1 },
      ],
    };
  },

  "[HOST-7] pages_heads of a link that ended is forbidden, and of a page that was deleted or never was, not found": async (driver) => {
    const { alice, url } = await scene(driver);
    const failing = (visit: Visit): Promise<string> => hostOf(driver, visit).fails(HEADS, {});
    await alice.ok(SET_ACCESS, sharing(1, PRIVATE));
    const ended = [await failing(anonymous(url)), await failing(viewer(2, url)), await failing(anonymous(url.replace(pageId(1), pageId(2))))];
    const owned = await headsFor(driver, viewer(1, url));
    await alice.ok(DELETE, deleting(1));
    return {
      got: [ended, owned, await failing(anonymous(url)), await failing(viewer(1, url))],
      want: [["Forbidden", "Forbidden", "NotFound"], { version: 1, seq: 0, viewerSeq: 0, comments: 0 }, ...times(2, "NotFound")],
    };
  },
};

/** What `pages_heads` says to a host that lets the Store wait. */
export const WAITING_CASES: Cases = {
  "[HOST-14] a host that says where the page is, and how long the Store may wait, learns of the next change": async (driver) => {
    const { alice, url } = await scene(driver);
    const before = await headsFor(driver, viewer(2, url));
    const waiting = { after: before, waitMs: driver.capability.limits.maxWaitMs };
    const learned = later(() => hostOf(driver, viewer(2, url)).ok(HEADS, waiting), before);
    await alice.ok(PUBLISH, page(1, 1));
    return { got: await learned, want: { ...waiting.after, version: 2 } };
  },

  "[HOST-14] a host that says where the page is no longer, or not how long the Store may wait, is answered at once": async (driver) => {
    const { url } = await scene(driver);
    const heads = await headsFor(driver, anonymous(url));
    const asked = [{ after: heads }, { after: { ...heads, comments: 1 }, waitMs: driver.capability.limits.maxWaitMs }, { waitMs: 1 }];
    const { maxWaitMs } = driver.capability.limits;
    return {
      got: await collected(asked, async (params) => [params, await hostOf(driver, anonymous(url)).ok(HEADS, params)]),
      want: [[{ after: heads }, heads], [{ after: { ...heads, comments: 1 }, waitMs: maxWaitMs }, heads], [{ waitMs: 1 }, heads]],
    };
  },

  "[HOST-15] a waitMs over maxWaitMs is beyond the limit, and maxWaitMs is less than requestTimeoutMs": async (driver) => {
    const { url } = await scene(driver);
    const { maxWaitMs, requestTimeoutMs } = driver.capability.limits;
    const longer = [{ waitMs: maxWaitMs + 1 }, { waitMs: requestTimeoutMs }];
    return { got: await collected(longer, (params) => hostOf(driver, anonymous(url)).fails(HEADS, params)), want: times(2, "LimitExceeded") };
  },

  "[HOST-16] a viewer who may no longer read the page gets the error while the Store waits, and no heads": async (driver) => {
    const { alice, url } = await scene(driver);
    const waiting = { after: await headsFor(driver, anonymous(url)), waitMs: driver.capability.limits.maxWaitMs };
    const refused = refusal(() => hostOf(driver, anonymous(url)).outcome(HEADS, waiting));
    await alice.ok(SET_ACCESS, sharing(1, PRIVATE));
    return { got: [waiting.after, await refused], want: [{ version: 1, seq: 0, comments: 0 }, "Forbidden"] };
  },
};

/** What `pages_heads` says of the state of a page, in a Store that has state. */
export const HEADS_IN_STATE_CASES: Cases = {
  "[HOST-7] seq moves with a commit to the page scope, and viewerSeq with a commit to the viewer's own scope, and with no other": async (driver) => {
    const { url } = await scene(driver);
    const [bob, carol] = [viewer(2, url), viewer(3, url)];
    const seen = (): Promise<Heads[]> => collected([anonymous(url), bob, carol], (visit) => headsFor(driver, visit));
    const before = await seen();
    await toolsOf(driver, { by: 1, on: 1 }).ok(COMMIT, touching());
    const afterPage = await seen();
    await collected([bob, bob, carol], (visit) => viewOf(driver, visit).ok(COMMIT, mine(committing([]))));
    const [nobody, signedIn] = [{ version: 1, seq: 0, comments: 0 }, { version: 1, seq: 0, viewerSeq: 0, comments: 0 }];
    return {
      got: [before, afterPage, await seen()],
      want: [
        [nobody, signedIn, signedIn],
        [{ ...nobody, seq: 1 }, { ...signedIn, seq: 1 }, { ...signedIn, seq: 1 }],
        [{ ...nobody, seq: 1 }, { ...signedIn, seq: 1, viewerSeq: 2 }, { ...signedIn, seq: 1, viewerSeq: 1 }],
      ],
    };
  },
};
