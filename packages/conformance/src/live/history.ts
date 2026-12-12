import { having, inPagesOfTwo, inTurn, tick, times } from "../store/kit.js";
import { type ActingCases, after, COMMIT, COMMITS, committing, doc, limitsOf, onlyIf, put, revisionsOf, STATE_GET, stored, within } from "../store/surface.js";
import { changesOf, HISTORY, historyOf, lines, merge, removeText, restore, stateOf, text, textAt, TEXTS } from "./texts.js";

const MS_PER_SECOND = 1000;

/** As many revisions of one text, each of which removes another letter. */
const LONG = 300;

const longTo = (count: number): string => lines(...Array.from({ length: count }, (_, n) => `${String(n).padStart(3, "0")}=`));

/** What the revisions of a live document come to, over its history. */
export const HISTORY_CASES: ActingCases = {
  "[LIVE-1] history returns each revision of a live document with who made it and when, and nothing of one that is not live": async (acting, driver) => {
    const first = await acting.ok(COMMIT, committing([merge("a", "1=h"), put("t", {})]));
    tick(driver);
    const second = await acting.ok(COMMIT, committing([removeText("a")]));
    const made = { by: acting.by };
    return {
      got: [await acting.ok(HISTORY, text("a")), await acting.ok(HISTORY, text("b")), await acting.ok(HISTORY, doc("t")), new Set([first.commit.at, second.commit.at]).size],
      want: [
        { revisions: [{ revision: 2, at: second.commit.at, ...made, deleted: true }, { revision: 1, at: first.commit.at, ...made, deleted: false }] },
        { revisions: [] },
        { revisions: [] },
        2,
      ],
    };
  },

  "[LIVE-9] a restore makes a document what a revision left it, as a new revision, also after a delete": async (acting) => {
    await acting.ok(COMMIT, committing([merge("a", "1=h", "2=i")]));
    await acting.ok(COMMIT, committing([merge("a", "1=", "3=o")]));
    const back = await changesOf(acting, [restore("a", [1, 2])]);
    const restored = await stateOf(acting, text("a"));
    await acting.ok(COMMIT, committing([removeText("a")]));
    await acting.ok(COMMIT, committing([restore("a", [2, 0])]));
    return {
      got: [back.map(({ revision }) => revision), restored, await stateOf(acting, text("a")), await historyOf(acting, "a")],
      want: [[3], lines("1.3=h", "1=", "2=i", "3="), lines("1.3=", "1=", "2.4=i", "2=", "3.4=o", "3="), [[5, false], [4, true], [3, false], [2, false], [1, false]]],
    };
  },

  "[LIVE-9] [STATE-17] a restore whose ifRevision no longer holds is a conflict": async (acting) => {
    await acting.ok(COMMIT, committing([merge("a", "1=h")]));
    await acting.ok(COMMIT, committing([merge("a", "2=i")]));
    return {
      got: [await acting.answers(COMMIT, committing([put("t", {}), restore("a", [1, 1])])), await acting.fails(COMMIT, committing([restore("a", [1, 0])])), await revisionsOf(acting, [restore("a", [1, 2])])],
      want: [["Conflict", 1], "Conflict", [3]],
    };
  },

  "[LIVE-10] every revision is kept, newest first, after its commit no longer is, and through a delete": async (acting, driver) => {
    await acting.ok(COMMIT, committing([merge("a", "1=h")]));
    await acting.ok(COMMIT, committing([merge("a", "2=i")]));
    await acting.ok(COMMIT, committing([removeText("a")]));
    driver.advance((driver.capability.limits.commitRetentionSeconds + 1) * MS_PER_SECOND);
    const forgotten = await acting.fails(COMMITS, after(0));
    await acting.ok(COMMIT, committing([merge("a", "3=o")]));
    await acting.ok(COMMIT, committing([merge("a", "4=!")]));
    const pages = await inPagesOfTwo((paging) => acting.ok(HISTORY, { ...text("a"), ...paging }));
    const states = await Promise.all([1, 2, 4, 5].map((revision) => stateOf(acting, textAt("a", revision))));
    return {
      got: [forgotten, pages.map(({ revisions }) => revisions.map(({ revision }) => revision)), pages.map((listed) => Object.keys(listed).length), states],
      want: ["ResyncRequired", [[5, 4], [3, 2], [1]], [2, 2, 1], [lines("1=h"), lines("1=h", "2=i"), lines("1=", "2=", "3=o"), lines("1=", "2=", "3=o", "4=!")]],
    };
  },

  "[LIVE-10] a document of hundreds of revisions can be read at each of them": async (acting) => {
    await inTurn(Array.from({ length: LONG }, (_, n) => n), (n) => acting.ok(COMMIT, committing([merge("a", `${String(n).padStart(3, "0")}=`)])));
    const { revisions } = await acting.ok(HISTORY, text("a"));
    return {
      got: [await Promise.all(revisions.map(({ revision }) => stateOf(acting, textAt("a", revision)))), await stateOf(acting, text("a")), revisions.length],
      want: [revisions.map(({ revision }) => longTo(revision)), longTo(LONG), 100],
    };
  },

  "[LIVE-11] get with a revision returns a live document as that revision left it": async (acting) => {
    const { commit } = await acting.ok(COMMIT, committing([merge("a", "1=h")]));
    await acting.ok(COMMIT, committing([merge("a", "2=i")]));
    return {
      got: [await acting.ok(STATE_GET, textAt("a", 1)), await stateOf(acting, text("a"))],
      want: [{ document: within(TEXTS, stored(commit, { id: "a", data: {}, revision: 1 })), state: lines("1=h") }, lines("1=h", "2=i")],
    };
  },

  "[LIVE-11] a revision that is not in the history, or that deleted the document, is not found": async (acting) => {
    await acting.ok(COMMIT, committing([merge("a", "1=h"), put("t", {})]));
    await acting.ok(COMMIT, committing([removeText("a")]));
    const missing = [0, 2, 3].map((revision) => textAt("a", revision));
    return {
      got: [await Promise.all([...missing, having(doc("t"), ["revision", 1])].map((params) => acting.fails(STATE_GET, params))), await acting.answers(COMMIT, committing([merge("b", "1=x"), restore("a", [2, 2])])), await historyOf(acting, "a")],
      want: [times(4, "NotFound"), ["NotFound", 1], [[2, true], [1, false]]],
    };
  },

  "[LIVE-11] [COMMON-5] a restore of a revision that is not in the history is decided after the limits and before a conflict": async (acting, driver) => {
    const tooLarge = merge("b", `${"a".repeat(limitsOf(driver).maxUpdateBytes)}=x`);
    const [lost, unmet] = [restore("a", [1, 1]), onlyIf(put("t", {}), 1)];
    return {
      got: [await acting.answers(COMMIT, committing([lost, tooLarge])), await acting.answers(COMMIT, committing([unmet, lost]))],
      want: [["LimitExceeded", 1], ["NotFound", 1]],
    };
  },
};
