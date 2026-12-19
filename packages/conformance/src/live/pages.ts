import type { Actor } from "@agentpages/protocol";
import { actingAs, agent, type Cases, collection, having, LINK_READ, LINK_WRITE, page, PUBLISH, readingType, SET_ACCESS, sharing, times, type, TYPE_GET, TYPE_PUBLISH, viewer } from "../store/kit.js";
import { actorOf, COMMIT, committing, doc, mine, put, seqOf, STATE_GET, type Surface, toolsOf, twoSides, viewOf, within } from "../store/surface.js";
import { LETTERS } from "./letters.js";
import { HISTORY, historyOf, lines, merge, ofTexts, stateOf, text, TEXTS } from "./texts.js";

/** The params that publish a version of type 1 which declares these collections. */
const declaring = (baseVersion: number, collections: object): unknown => having(type(1, baseVersion), { collections });

const liveUnder = (model: string): { live: string } => ({ live: model });

const saving = (by: Surface, ...letters: string[]): Promise<unknown> => by.answers(COMMIT, committing([merge("a", ...letters)]));

/** How a letter is signed by `actor`. */
const signOf = (actor: Actor): string => `@${"id" in actor ? actor.id : actor.kind}`;

const AGENT_SIGN = "@agent";

/** The letter `h` under the id `at`, signed by `sign`. */
const letterOf = (at: number, sign: string): string => `${String(at)}=h${sign}`;

/** What live documents have to do with pages, with their viewers and with types. */
export const TEXT_PAGE_CASES: Cases = {
  "[LIVE-4] a page of html, and a viewer's own scope, hold nothing live": async (driver) => {
    const alice = actingAs(driver, agent(1));
    await alice.ok(PUBLISH, page(1, 0));
    const { url } = await alice.ok(PUBLISH, having(page(2, 0), { content: await ofTexts(alice, 2) }));
    const ops = [put("b", {}), merge("a", "1=h")];
    return {
      got: [
        await toolsOf(driver, { by: 1, on: 1 }).answers(COMMIT, committing(ops)),
        await viewOf(driver, viewer(1, url)).answers(COMMIT, mine(committing(ops))),
        await seqOf(viewOf(driver, viewer(1, url)), ops),
      ],
      want: [["InvalidParams", 1], ["InvalidParams", 1], 1],
    };
  },

  "[LIVE-1] [ACCESS-4] a link holder who may read a page reads its history, and may not merge": async (driver) => {
    const alice = actingAs(driver, agent(1));
    await alice.ok(PUBLISH, having(page(1, 0), { content: await ofTexts(alice, 1) }));
    const { url } = await alice.ok(SET_ACCESS, sharing(1, LINK_READ));
    const [owner, bob] = [viewOf(driver, viewer(1, url)), viewOf(driver, viewer(2, url))];
    const ops = [merge("a", "1=h")];
    await owner.ok(COMMIT, committing(ops));
    return {
      got: [await bob.fails(COMMIT, committing(ops)), await historyOf(bob, "a"), await viewOf(driver, viewer(2, `${url}x`)).fails(HISTORY, text("a"))],
      want: ["Forbidden", [[1, false]], "Forbidden"],
    };
  },

  "[LIVE-16] nobody merges under a name that someone else wrote under first, and a merge that is refused takes no name": async (driver) => {
    const alice = actingAs(driver, agent(1));
    await alice.ok(PUBLISH, having(page(1, 0), { content: await ofTexts(alice, 1) }));
    const { url } = await alice.ok(SET_ACCESS, sharing(1, LINK_WRITE));
    const [ann, ben] = [viewOf(driver, viewer(2, url)), viewOf(driver, viewer(3, url))];
    const [held, another, taken] = ["ann_1=h", "cat_1=c", "ann_2=n"];
    const [hers, mixed] = [[merge("a", taken)], [merge("a", another, taken)]];
    await ann.ok(COMMIT, committing([merge("a", held), merge("b", "ben_1=h")]));
    return {
      got: [
        await ben.answers(COMMIT, committing(hers)),
        await ben.answers(COMMIT, committing(mixed)),
        await seqOf(ann, hers),
        await seqOf(ann, mixed),
        await seqOf(ben, [merge("a", held, "ben_1=b")]),
        await stateOf(ann, text("a")),
      ],
      want: [["InvalidParams", 0], ["InvalidParams", 0], 2, 3, 4, lines("ann_1=h", "ann_2=n", "ben_1=b", "cat_1=c")],
    };
  },

  "[LIVE-17] a Store tells the model who writes, and nobody writes in the name of someone else": async (driver) => {
    const alice = actingAs(driver, agent(1));
    await alice.ok(PUBLISH, having(page(1, 0), { content: await ofTexts(alice, 1) }));
    const { url } = await alice.ok(SET_ACCESS, sharing(1, LINK_WRITE));
    const [bob, carol, tools] = [viewOf(driver, viewer(2, url)), viewOf(driver, viewer(3, url)), toolsOf(driver, { by: 1, on: 1 })];
    const [bobs, carols] = [signOf(await actorOf(driver, viewer(2, url))), signOf(await actorOf(driver, viewer(3, url)))];
    const refused = [await saving(carol, letterOf(1, bobs)), await saving(carol, letterOf(1, AGENT_SIGN)), await saving(tools, letterOf(1, bobs))];
    await saving(bob, letterOf(1, bobs));
    await saving(carol, letterOf(2, carols));
    await saving(tools, letterOf(3, AGENT_SIGN));
    return { got: [refused, await stateOf(bob, text("a"))], want: [[1, 2, 3].map(() => ["InvalidParams", 0]), lines("1=h", "2=h", "3=h")] };
  },

  "[STORE-13] an agent that asks for a history that is not there is told, and a view finds it empty": async (driver) => {
    const [tools, view] = await twoSides(driver, ofTexts);
    const ops = [put("t", {})];
    const made = [await seqOf(tools, ops), await seqOf(view, ops)];
    const asked = [text("b"), doc("t"), within("none", doc("t"))];
    const past = having(doc("t"), { revision: 1 });
    return {
      got: [made, await Promise.all(asked.map((params) => tools.fails(HISTORY, params))), await Promise.all(asked.map((params) => view.ok(HISTORY, params))), await tools.fails(STATE_GET, past), await view.fails(STATE_GET, past)],
      want: [[1, 1], ["NotFound", "InvalidParams", "InvalidParams"], asked.map(() => ({ revisions: [] })), "InvalidParams", "NotFound"],
    };
  },

  "[LIVE-15] [TYPES-12] a collection is live under a model the Store has, in every version of its type or in none": async (driver) => {
    const alice = actingAs(driver, agent(1));
    const [live, plain] = [liveUnder(LETTERS), collection({})];
    const unknown = await alice.fails(TYPE_PUBLISH, declaring(0, { fine: live, texts: liveUnder(TEXTS) }));
    await alice.ok(TYPE_PUBLISH, declaring(0, { texts: live, tasks: plain }));
    const changed = await Promise.all([{ texts: plain }, { tasks: live }].map((collections) => alice.fails(TYPE_PUBLISH, declaring(1, collections))));
    await alice.ok(TYPE_PUBLISH, declaring(1, { texts: live, notes: live }));
    return {
      got: [unknown, changed, (await alice.ok(TYPE_GET, readingType(1))).collections],
      want: ["InvalidParams", times(2, "InvalidParams"), { texts: live, notes: live }],
    };
  },
};
