import { proseModel } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { idBytes, structUpdate, varString } from "./support/forged.ts";
import { kept, type Kept, markerOf, mergedInto, readText, refusalOf, writtenFirst } from "./support/prose-live.ts";

/** Letters of a client that say what they were made right of, or that nothing was there, and what left of. */
const letters = ({ client, clock }: Y.ID, [origin, right]: [Y.ID[], Y.ID]): Uint8Array =>
  structUpdate({ client, clock, struct: [0x44 | (origin.length * 0x80), ...origin.flatMap(idBytes), ...idBytes(right), ...varString("ab")] });

const [LAST, FIRST, MIDDLE, END] = [Y.createID(1, 0), Y.createID(1, 1), Y.createID(3, 0), Y.createID(2, 0)];

/** The letters `ab` and `l` of client 1, the later of them first, `ab` of client 3 and `z` of client 2. */
const company = (): Kept => {
  const document = kept();
  const block = writtenFirst(2, (text) => {
    text.insert(0, "z");
    text.insertEmbed(1, markerOf({ type: "textblock", id: "a" }));
  });
  mergedInto(document, Y.mergeUpdates([writtenFirst(1, (text) => { text.insert(0, "l"); }), block]));
  mergedInto(document, letters(FIRST, [[], LAST]));
  mergedInto(document, letters(MIDDLE, [[LAST], END]));
  return document;
};

test.each<[string, Uint8Array]>([
  ["nothing before them, where their writer had letters", letters(Y.createID(9, 0), [[], MIDDLE])],
  ["what they come after and, right of them, what that comes after", Y.mergeUpdates([letters(Y.createID(9, 0), [[MIDDLE], END]), letters(Y.createID(9, 2), [[Y.createID(9, 1)], Y.createID(9, 0)])])],
  ["the end of what another writer brings with them, and stand before its start", Y.mergeUpdates([letters(Y.createID(5, 0), [[Y.createID(3, 1)], END]), letters(Y.createID(4, 0), [[Y.createID(3, 1)], Y.createID(5, 1)])])],
])("[PROSE-12] letters that name %s are refused", (_what, update) => {
  const document = company();
  const before = readText(document);

  expect(refusalOf(proseModel.merge(document, update))).toStrictEqual({ error: "InvalidParams", message: expect.stringContaining("where they say they were not") as unknown });
  expect(readText(document)).toBe(before);
});
