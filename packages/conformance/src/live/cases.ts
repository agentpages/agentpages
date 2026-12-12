import { fromBase64, toBase64 } from "@agentpages/protocol";
import { type Cases, having } from "../store/kit.js";
import { type ActingCases, after, COMMIT, COMMITS, committing, limitsOf, listing, onBoth, onlyIf, put, remove, retyped, seqOf, STATE_GET, STATE_LIST, stored, within } from "../store/surface.js";
import { HISTORY_CASES } from "./history.js";
import { lettersModel } from "./letters.js";
import { TEXT_PAGE_CASES } from "./pages.js";
import { changesOf, historyOf, lines, merge, ofTexts, removeText, restore, stateOf, text, textAt, TEXTS } from "./texts.js";

/** A line of exactly so many bytes, which no other `n` gives. */
const lineOf = (bytes: number, n: number): string => `${String(n).padStart(bytes - 2, "a")}=x`;

const ON_BOTH: ActingCases = {
  "[LIVE-2] the data of a live document is empty, and get alone returns its state, also once it is deleted": async (acting) => {
    const { commit } = await acting.ok(COMMIT, committing([merge("a", "1=h", "2=i"), merge("c", "1=h")]));
    await acting.ok(COMMIT, committing([removeText("c")]));
    const document = within(TEXTS, stored(commit, { id: "a", data: {}, revision: 1 }));
    return {
      got: [await acting.ok(STATE_GET, text("a")), await acting.ok(STATE_GET, text("b")), await acting.ok(STATE_GET, text("c")), await acting.ok(STATE_LIST, within(TEXTS, listing()))],
      want: [{ document, state: lines("1=h", "2=i") }, { document: null }, { document: null, state: lines("1=") }, { documents: [document], seq: 2 }],
    };
  },

  "[LIVE-3] a merge creates a live document or merges into it, and the order of updates leaves the same state": async (acting) => {
    const [one, two, three] = ["1=h", "2=i", "1="];
    await acting.ok(COMMIT, committing([merge("a", one), merge("b", three)]));
    await acting.ok(COMMIT, committing([merge("a", two), merge("b", two)]));
    const changes = await changesOf(acting, [merge("a", three), merge("b", one, "3=o")]);
    return {
      got: [changes.map(({ revision }) => revision), await stateOf(acting, text("a")), await stateOf(acting, text("b"))],
      want: [[3, 3], lines("1=", "2=i"), lines("1=", "2=i", "3=o")],
    };
  },

  "[LIVE-4] a put into a live collection, and a merge or a restore into any other, is malformed": async (acting) => {
    const fine = merge("a", "1=h");
    const refused = [within(TEXTS, put("b", {})), within("tasks", merge("b", "1=h")), within("tasks", restore("b", [1, 1])), within("none", merge("b", "1=h"))];
    const answers = await Promise.all(refused.map((op) => acting.answers(COMMIT, committing([fine, op]))));
    return {
      got: [answers, (await changesOf(acting, [fine, put("b", {})])).map(({ id }) => id)],
      want: [refused.map(() => ["InvalidParams", 1]), ["a", "b"]],
    };
  },

  "[LIVE-5] an update the model cannot read, or that builds on one the document does not hold, is malformed": async (acting) => {
    const building = merge("a", "2=i<1");
    const before = [await acting.answers(COMMIT, committing([put("b", {}), merge("a", "?")])), await acting.answers(COMMIT, committing([building]))];
    const held = await stateOf(acting, text("a"));
    await acting.ok(COMMIT, committing([merge("a", "1=h")]));
    await acting.ok(COMMIT, committing([building]));
    return {
      got: [before, held, await stateOf(acting, text("a")), await acting.ok(STATE_LIST, listing())],
      want: [[["InvalidParams", 1], ["InvalidParams", 0]], undefined, lines("1=h", "2=i"), { documents: [], seq: 2 }],
    };
  },

  "[LIVE-6] a merge that brings nothing new, or a restore of what the document holds, changes nothing": async (acting) => {
    await acting.ok(COMMIT, committing([merge("a", "1=h", "2=i")]));
    const nothing = [await acting.ok(COMMIT, committing([merge("a", "2=i")])), await acting.ok(COMMIT, committing([restore("a", [1, 1])]))];
    return {
      got: [nothing.map(({ commit }) => [commit.seq, commit.changes]), await historyOf(acting, "a")],
      want: [[[2, []], [3, []]], [[1, false]]],
    };
  },

  "[LIVE-7] the change of a merge or of the delete of a live document carries its update, and that of a put or another delete carries none": async (acting) => {
    const first = await acting.ok(COMMIT, committing([put("t", {}), merge("a", "1=h", "2=i")]));
    const second = await acting.ok(COMMIT, committing([remove("t"), removeText("a")]));
    const document = within(TEXTS, stored(first.commit, { id: "a", data: {}, revision: 1 }));
    return {
      got: [first.commit.changes, second.commit.changes, await acting.ok(COMMITS, after(0))],
      want: [
        [
          { collection: "tasks", id: "t", revision: 1, document: stored(first.commit, { id: "t", data: {}, revision: 1 }) },
          { collection: TEXTS, id: "a", revision: 1, document, update: lines("1=h", "2=i") },
        ],
        [
          { collection: "tasks", id: "t", revision: 2, document: null },
          { collection: TEXTS, id: "a", revision: 2, document: null, update: lines("1=", "2=") },
        ],
        { commits: [first.commit, second.commit], seq: 2 },
      ],
    };
  },

  "[LIVE-7] the update of a restore takes a holder of the revision before to the one it makes": async (acting) => {
    await acting.ok(COMMIT, committing([merge("a", "1=h", "2=i")]));
    await acting.ok(COMMIT, committing([merge("a", "1=", "3=o")]));
    const held = await stateOf(acting, text("a"));
    const [update] = (await changesOf(acting, [restore("a", [1, 2])])).map((change) => change.update);
    const parts = [held, update].map((bytes) => fromBase64(String(bytes)));
    return {
      got: [await stateOf(acting, text("a")), await stateOf(acting, textAt("a", 2))],
      want: [toBase64(lettersModel.state({ session: "", parts })), held],
    };
  },

  "[LIVE-8] what the model repairs is in the update and in the notices of the change": async (acting) => {
    const changes = await changesOf(acting, [merge("a", "1=("), merge("b", "1=h")]);
    return {
      got: [changes.map(({ update, notices }) => [update, notices]), await stateOf(acting, text("a"))],
      want: [[[lines("1.=)", "1=("), ["The bracket at 1 was closed."]], [lines("1=h"), undefined]], lines("1.=)", "1=(")],
    };
  },

  "[LIVE-12] an update of more than maxUpdateBytes is beyond the limit, which is decided before the update is read": async (acting, driver) => {
    const { maxUpdateBytes } = limitsOf(driver);
    return {
      got: [
        await acting.answers(COMMIT, committing([merge("a", "?"), merge("b", lineOf(maxUpdateBytes + 1, 0))])),
        (await changesOf(acting, [merge("b", lineOf(maxUpdateBytes, 0))])).length,
      ],
      want: [["LimitExceeded", 1], 1],
    };
  },

  "[LIVE-13] a state of more than maxLiveBytes is beyond the limit, after what is wrong with an op and before a conflict": async (acting, driver) => {
    const { maxUpdateBytes, maxLiveBytes } = limitsOf(driver);
    const rows = Math.ceil(maxLiveBytes / maxUpdateBytes);
    const length = Math.floor((maxLiveBytes - 3 - rows) / rows);
    await Promise.all(Array.from({ length: rows }, (_, n) => acting.ok(COMMIT, committing([merge("a", lineOf(length, n))]))));
    const left = maxLiveBytes - rows * (length + 1);
    const tooLarge = merge("a", lineOf(maxLiveBytes - rows * length + 1, rows));
    return {
      got: [
        await acting.answers(COMMIT, committing([tooLarge, merge("b", "?")])),
        await acting.answers(COMMIT, committing([onlyIf(put("c", {}), 1), tooLarge])),
        (await changesOf(acting, [merge("a", lineOf(left, rows))])).length,
      ],
      want: [["InvalidParams", 1], ["LimitExceeded", 1], 1],
    };
  },

  "[REL-2] [REL-3] a merge repeated with its opId is applied once and gets the first commit again, and other ops under it are malformed": async (acting) => {
    const params = committing([merge("a", "1=(")]);
    const first = await acting.ok(COMMIT, params);
    await acting.ok(COMMIT, committing([merge("a", "1=")]));
    return {
      got: [await acting.ok(COMMIT, params), await acting.fails(COMMIT, having(params, ["ops", [merge("a", "2=h")]])), await historyOf(acting, "a")],
      want: [first, "InvalidParams", [[2, false], [1, false]]],
    };
  },

  "[STATE-9] a commit that is refused makes no revision of a live document": async (acting) => {
    const refused = await acting.answers(COMMIT, committing([merge("a", "1=h"), onlyIf(put("t", {}), 1)]));
    const seq = await seqOf(acting, [merge("a", "2=i")]);
    return { got: [refused, seq, await historyOf(acting, "a")], want: [["Conflict", 1], 1, [[1, false]]] };
  },

  "[TYPES-12] a type version that leaves a live collection out does not change it: its documents stay live": async (acting, driver) => {
    await acting.ok(COMMIT, committing([merge("a", "1=h")]));
    await retyped(driver, { page: acting.page, collections: {} });
    const refused = await acting.answers(COMMIT, committing([merge("a", "2=i")]));
    await acting.ok(COMMIT, committing([removeText("a")]));
    return { got: [refused, await stateOf(acting, textAt("a", 1)), await historyOf(acting, "a")], want: [["InvalidParams", 0], lines("1=h"), [[2, true], [1, false]]] };
  },
};

/** What a Store that has the model `letters` does with live documents, through the tools of an agent and the methods of a view. */
export const LIVE_CASES: Cases = { ...onBoth(ON_BOTH, ofTexts), ...onBoth(HISTORY_CASES, ofTexts), ...TEXT_PAGE_CASES };
