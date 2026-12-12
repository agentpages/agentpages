import { expect, test } from "vitest";
import { blocksOf, doneBy, editedIn, letterIds, mergedInto, readText, writtenAs } from "./support/prose-live.ts";

/** The letters that an agent leaves what they were to Yjs when it makes a line another one, and a dot for each that it writes. */
const keptOf = (was: string, now: string): string => {
  const document = writtenAs(was);
  const before = new Set(letterIds(document, 0));
  editedIn(document, { op: "replace", target: { find: was }, content: { text: now } });
  const units = letterIds(document, 0).map((id, at) => (before.has(id) ? now.charAt(at) : "."));
  expect(blocksOf(document)).toStrictEqual([now]);
  return units.join("");
};

test.each([
  ["reading it", "editing it", "....ing it"],
  ["one two three", "one 2 three 4", "one . three.."],
  ["a1_b c", "b1_a c", ".... c"],
  ["aab", "ab", "ab"],
  ["ab", "aab", "a.b"],
  ["\u{4E00}\u{4E8C}\u{4E09}", "\u{4E8C}\u{4E00}\u{4E09}", "\u{4E8C}.\u{4E09}"],
  ["so  far", "so far", "so far"],
])("[PROSE-15] %j made %j keeps the words that stay, and of a word what it starts and ends with", (...[was, now, kept]) => {
  expect(keptOf(was, now)).toBe(kept);
});

test.each([
  ["\u{1F300}", "\u{1F301}"],
  ["\u{1F468}‍\u{1F469}‍\u{1F467}", "\u{1F468}‍\u{1F469}‍\u{1F466}"],
  ["é", "è"],
])("[PROSE-19] a letter of many code units, %s, is written whole in the place of another", (was, now) => {
  expect(keptOf(`a ${was} b`, `a ${now} b`)).toBe(`a ${".".repeat(now.length)} b`);
});

test("[PROSE-19] an emoji that an agent changes while a person types in its line stays whole", () => {
  const document = writtenAs("a \u{1F300} b");
  const update = doneBy(document, (text) => { text.insert(0, "x"); });
  editedIn(document, { op: "replace", target: { find: "\u{1F300}" }, content: { text: "\u{1F301}" } });
  mergedInto(document, update);

  expect(readText(document)).toContain("xa \u{1F301} b");
});

test("[PROSE-15] words that an agent makes bold are, and the ones between them are not", () => {
  const document = writtenAs("one two three");
  const before = letterIds(document, 0);
  editedIn(document, { op: "replace", target: { find: "one two three" }, content: { markdown: "**one** two **three**" } });

  expect(readText(document)).toContain("**one** two **three**");
  expect(letterIds(document, 0)).toStrictEqual(before);
});
