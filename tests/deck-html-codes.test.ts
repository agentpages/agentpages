import { expect, test } from "vitest";
import { faultsOf, refused } from "./support/deck-html.js";

/** What is wrong with some HTML: the code of each fault, and the attribute or property it is about. */
const FAULTS: readonly (readonly [html: string, faults: readonly (readonly [code: string, property?: string])[]])[] = [
  ['<p foo="1">a</p>', [["attribute_unknown", "foo"]]],
  ['<p step="x">a</p>', [["attribute_value", "step"]]],
  ['<img alt="">', [["attribute_missing", "src"]]],
  ['<img src="file:none" alt="">', [["file_none", "src"]]],
  ['<img src="file:dusk\n" alt="">', [["attribute_value", "src"]]],
  ['<p xdata-a="1" data-="1" xaria-a="1" aria-="1" rolex="1" arole="1">a</p>', ["xdata-a", "data-", "xaria-a", "aria-", "rolex", "arole"].map((name) => ["attribute_unknown", name] as const)],
  ...["box-shadow:0 0 1px red", "vertical-align:top", "padding-left:4px", "border-bottom:1px solid red"].map((look) => [`<div><span style="${look}">x</span><p>y</p></div>`, [["words_box", look.slice(0, look.indexOf(":"))]]] as const),
  ["<svg><a/></svg>", [["drawing_form"]]],
  ["<svg><script><p/></script></svg>", [["drawing_form"]]],
  ['<svg><path href="x"/></svg>', [["drawing_form", "href"]]],
  ['<svg><path style="mix-blend-mode:multiply"/></svg>', [["drawing_form", "mix-blend-mode"]]],
  ['<svg><path style="mix-blend-mode:foo"/></svg>', [["drawing_form", "mix-blend-mode"]]],
  ['<svg><path style="text-decoration-color:red"/></svg>', [["drawing_form", "text-decoration-color"]]],
  ['<p>a</p><svg><path style="filter:blur(1px)"/></svg>', [["drawing_form", "filter"]]],
  ['<svg><path style="xfilter:1;displayed:1"/></svg>', [["drawing_form", "xfilter"], ["drawing_form", "displayed"]]],
  ['<svg><path style="font-size:a"/></svg>', [["style_value", "font-size"]]],
  ['<svg style="mix-blend-mode:foo"><path/></svg>', [["style_value", "mix-blend-mode"]]],
  [
    '<svg><path subclass="a" classes="a" ydata-a="a" data-="a" yaria-a="a" aria-="a" xxmlns="a" xmlnsx="a" xmlns:="a"/></svg>',
    ["subclass", "classes", "ydata-a", "data-", "yaria-a", "aria-", "xxmlns", "xmlnsx", "xmlns:"].map((name) => ["drawing_form", name] as const),
  ],
];

test.for(FAULTS)("[DECK-3] what is wrong with %s is named with a code and what it is about", ([html, faults]) => {
  const found = faultsOf(`<section>${html}</section>`);
  expect(found.map(({ code, property }) => [code, property])).toEqual(faults.map(([code, property]) => [code, property]));
});

test("[DECK-3] one bad attribute of a slide is refused with its code, and the good one beside it is not", () => {
  const found = faultsOf('<section transition="fade" lang="a b"><p>a</p></section>');
  expect(found).toMatchObject([{ code: "attribute_value", property: "lang" }]);
});

const MISSING = '<section><img src="file:none" alt=""></section>';

test("[DECK-3] a file that is missing is refused with the files there are, thirty at most", () => {
  const files = Array.from({ length: 31 }, (_, at) => `f${String(at)}`);
  expect(refused(MISSING, { files: new Set(files) })).toEqual([`line 1, column 15, <img>: src is "file:none", which is no file of the page. There are: ${files.slice(0, 30).map((id) => `file:${id}`).join(", ")}`]);
});

test("[DECK-3] on a page without files, the refusal says to put one there", () => {
  expect(refused(MISSING, { files: new Set() })).toEqual(['line 1, column 15, <img>: src is "file:none", which is no file of the page. The page has no files: put the picture there first']);
});
