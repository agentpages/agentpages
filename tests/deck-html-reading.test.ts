import { expect, test } from "vitest";
import { refused } from "./support/deck-html.js";

const PICTURE = '<section><img src="file:moon" alt=""></section>';

test("[DECK-3] a file that the page does not have is refused with the first thirty it has, or with what to do when it has none", () => {
  const files = new Set(Array.from({ length: 31 }, (_, at) => `f${String(at)}`));

  expect(refused(PICTURE, { files: new Set() })).toStrictEqual(['line 1, column 15, <img>: src is "file:moon", which is no file of the page. The page has no files: put the picture there first']);
  expect(refused(PICTURE, { files })).toStrictEqual([`line 1, column 15, <img>: src is "file:moon", which is no file of the page. There are: ${[...files].slice(0, 30).map((id) => `file:${id}`).join(", ")}`]);
});
