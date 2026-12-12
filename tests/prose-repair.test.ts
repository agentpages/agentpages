import { runsIn } from "@agentpages/prose";
import { expect, test } from "vitest";
import { blocksOf, doneBy, editedIn, idsOf, type Kept, kept, markerOf, mergedInto, noticesOf, writtenAs } from "./support/prose-live.ts";

/** The id that a document of a session gives to a block that came without one. */
const idGiven = (document: Kept): string | undefined => {
  mergedInto(document, doneBy(document, (text) => { text.insertEmbed(0, markerOf({ type: "textblock" })); }));
  return idsOf(document)[0];
};

test("[PROSE-14] the ids that a document gives are others in another document, and after another change", () => {
  const [one, other]: [Kept, Kept] = [{ session: "one", parts: [] }, { session: "other", parts: [] }];
  const ids = [idGiven(one), idGiven(other), idGiven(one)];

  expect(new Set(ids).size).toBe(3);
  expect(ids).not.toContain(null);
});

test("[PROSE-14] an empty id is none, and the blocks after it are edited where they are", () => {
  const document = writtenAs("one\n\ntwo\n\nthree");
  const change = mergedInto(document, doneBy(document, (text) => { runsIn(text)[0]?.marker?.set("id", ""); }));
  editedIn(document, { op: "replace", target: { find: "two" }, content: { text: "2" } });

  expect(change?.notices).toStrictEqual(["Blocks without an id of their own got one: 1."]);
  expect(blocksOf(document)).toStrictEqual(["one", "2", "three"]);
});

test("[PROSE-13] letters of several styles that no block ends are named as one line in the notice", () => {
  const document = kept();
  const notices = noticesOf(document, doneBy(document, (text) => {
    text.insert(0, "some ");
    text.insert(5, "bold", { bold: {} });
    text.insert(9, " words", { bold: null });
  }));

  expect(notices.flat().join(" ")).toContain("some bold words");
  expect(blocksOf(document)).toStrictEqual(["some bold words"]);
});
