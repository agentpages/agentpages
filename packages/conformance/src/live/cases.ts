import { type Capability, fromBase64 } from "@agentpages/protocol";
import { type Cases, having, inTurn } from "../store/kit.js";
import { type ActingCases, after, COMMIT, COMMITS, committing, limitsOf, listing, onBoth, onlyIf, put, remove, retyped, seqOf, STATE_GET, STATE_LIST, stored, within } from "../store/surface.js";
import { HISTORY_CASES } from "./history.js";
import { LETTERS } from "./letters.js";
import { TEXT_PAGE_CASES } from "./pages.js";
import { changesOf, historyOf, lines, merge, ofTexts, removeText, restore, stateOf, text, textAt, TEXTS, unreadable } from "./texts.js";

/** A line of exactly so many bytes, which no other `n` gives. */
const lineOf = (bytes: number, n: number): string => `${String(n).padStart(bytes - 2, "a")}=x`;

const ON_BOTH: ActingCases = {
  "[LIVE-2] the data of a live document is empty, and get returns its state, also once it is deleted, and so does a list that is asked for states": async (acting) => {
    const { commit } = await acting.ok(COMMIT, committing([merge("a", "1=h", "2=i"), merge("c", "1=h")]));
    await acting.ok(COMMIT, committing([removeText("c")]));
    const document = within(TEXTS, stored(commit, { id: "a", data: {}, revision: 1 }));
    return {
      got: [await acting.ok(STATE_GET, text("a")), await acting.ok(STATE_GET, text("b")), await acting.ok(STATE_GET, text("c")), await acting.ok(STATE_LIST, within(TEXTS, listing())), await acting.ok(STATE_LIST, { ...within(TEXTS, listing()), states: true })],
      want: [
        { document, state: lines("1=h", "2=i") },
        { document: null },
        { document: null, state: lines("1=") },
        { documents: [document], seq: 2 },
        { documents: [{ ...document, state: lines("1=h", "2=i") }], seq: 2 },
      ],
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
    const [fine, json, update, back] = [put("a", {}), put("b", {}), merge("b", "1=h"), restore("b", [1, 1])];
    const misplaced = [within(TEXTS, json), within(json.collection, update), within(json.collection, back), within(update.id, update)];
    const answers = await Promise.all(misplaced.map((op) => acting.answers(COMMIT, committing([fine, op]))));
    const refused = ["InvalidParams", 1];
    return {
      got: [answers, (await changesOf(acting, [json, update])).length, (await changesOf(acting, [fine, back])).length],
      want: [[refused, refused, refused, refused], 2, 1],
    };
  },

  "[LIVE-5] an update the model cannot read, or that builds on one the document does not hold, is malformed": async (acting) => {
    const building = merge("a", "2=i<1");
    const refused = [await acting.answers(COMMIT, committing([put("b", {}), unreadable(building.id)])), await acting.answers(COMMIT, committing([building]))];
    const before = await acting.ok(STATE_GET, text("a"));
    await acting.ok(COMMIT, committing([merge("a", "1=h")]));
    await acting.ok(COMMIT, committing([building]));
    return {
      got: [refused, before, await stateOf(acting, text("a")), await acting.ok(STATE_LIST, listing())],
      want: [[["InvalidParams", 1], ["InvalidParams", 0]], { document: null }, lines("1=h", "2=i"), { documents: [], seq: 2 }],
    };
  },

  "[LIVE-6] a merge that brings nothing new, or a restore of what the document holds, changes nothing": async (acting) => {
    await acting.ok(COMMIT, committing([merge("a", "1=h", "2=i")]));
    const changes = [await changesOf(acting, [put("t", {}), merge("a", "2=i")]), await changesOf(acting, [put("u", {}), restore("a", [1, 1])])];
    return {
      got: [changes.map((made) => made.map(({ id }) => id)), await stateOf(acting, text("a")), await historyOf(acting, "a")],
      want: [[["t"], ["u"]], lines("1=h", "2=i"), [[1, false]]],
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
    await inTurn([held, update], (bytes) => acting.ok(COMMIT, committing([having(merge("b"), { update: bytes })])));
    const restored = lines("1.3=h", "1=", "2=i", "3=");
    return {
      got: [held, await stateOf(acting, text("a")), await stateOf(acting, text("b")), await stateOf(acting, textAt("a", 2))],
      want: [lines("1=", "2=i", "3=o"), restored, restored, held],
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
        await acting.answers(COMMIT, committing([unreadable("a"), merge("b", lineOf(maxUpdateBytes + 1, 0))])),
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
    const other = merge("b", "1=h");
    return {
      got: [
        await acting.answers(COMMIT, committing([tooLarge, unreadable(other.id)])),
        await acting.answers(COMMIT, committing([onlyIf(put("c", {}), 1), tooLarge])),
        (await changesOf(acting, [merge("a", lineOf(left, rows)), other])).length,
        fromBase64(String(await stateOf(acting, text("a")))).length,
      ],
      want: [["InvalidParams", 1], ["LimitExceeded", 1], 2, maxLiveBytes],
    };
  },

  "[LIVE-19] a page of a list with states ends before they are more than maxLiveBytes, and the next one goes on from there": async (acting, driver) => {
    const { maxUpdateBytes, maxLiveBytes } = limitsOf(driver);
    const rows = Math.ceil((maxLiveBytes * 2) / 3 / maxUpdateBytes);
    const large = (id: string): Promise<unknown>[] => Array.from({ length: rows }, (_, n) => acting.ok(COMMIT, committing([merge(id, lineOf(maxUpdateBytes, n))])));
    await Promise.all([...large("a"), ...large("b"), acting.ok(COMMIT, committing([merge("c", "1=h")]))]);
    const params = { ...within(TEXTS, listing()), states: true };
    const first = await acting.ok(STATE_LIST, params);
    const next = await acting.ok(STATE_LIST, { ...params, cursor: first.nextCursor });
    return { got: [first.documents.map(({ id }) => id), next.documents.map(({ id }) => id), next.nextCursor], want: [["a"], ["b", "c"], undefined] };
  },

  "[REL-2] [REL-3] a merge repeated with its opId is applied once and gets the first commit again, and other ops under it are malformed": async (acting) => {
    const params = committing([merge("a", "1=(")]);
    const first = await acting.ok(COMMIT, params);
    const others = [merge("a", "1=")];
    const refused = await acting.fails(COMMIT, having(params, { ops: others }));
    await acting.ok(COMMIT, committing(others));
    return {
      got: [await acting.ok(COMMIT, params), refused, await historyOf(acting, "a")],
      want: [first, "InvalidParams", [[2, false], [1, false]]],
    };
  },

  "[STATE-9] a commit that is refused makes no revision of a live document": async (acting) => {
    const refused = await acting.answers(COMMIT, committing([merge("a", "1=h"), onlyIf(put("t", {}), 1)]));
    const seq = await seqOf(acting, [merge("a", "2=i")]);
    return { got: [refused, seq, await historyOf(acting, "a")], want: [["Conflict", 1], 1, [[1, false]]] };
  },

  "[TYPES-12] a type version that leaves a live collection out does not change it: its documents stay live": async (acting, driver) => {
    const ops = [merge("a", "1=h")];
    await acting.ok(COMMIT, committing(ops));
    await retyped(driver, { page: acting.page, collections: {} });
    const refused = await acting.answers(COMMIT, committing(ops));
    await acting.ok(COMMIT, committing([removeText("a")]));
    return { got: [refused, await stateOf(acting, textAt("a", 1)), await historyOf(acting, "a")], want: [["InvalidParams", 0], lines("1=h"), [[2, true], [1, false]]] };
  },
};

/** What a Store that has the model `letters` does with live documents, through the tools of an agent and the methods of a view. */
export const liveCasesOf = ({ state }: Capability): Cases =>
  state?.models.includes(LETTERS) === true ? { ...onBoth(ON_BOTH, ofTexts), ...onBoth(HISTORY_CASES, ofTexts), ...TEXT_PAGE_CASES } : {};
