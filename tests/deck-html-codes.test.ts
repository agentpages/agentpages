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
  ["<canvas></canvas>", [["tag_unknown"]]],
  ['<span style="padding:4px"><p>a</p></span>', [["words_box", "padding"]]],
  ["<style>p::before{content:counter(a)}</style><p>a</p>", [["style_value", "content"]]],
  ['<table><tr><td style="display:flex"><span>a</span><b>b</b></td></tr></table>', [["style_value", "display"]]],
  ['<chart>{"mark":"bar"}\n\na<blink>b</blink></chart>', [["chart_form"]]],
  ['<p id="a b">a</p>', [["attribute_value", "id"]]],
  ['<p id="a">a</p><p id="a">b</p>', [["id_taken", "id"]]],
  ['<line from="none" to="1,2">', [["target_none", "from"]]],
  ['<p>a <a href="javascript:x">b</a></p>', [["attribute_value", "href"]]],
  ["<chart></chart>", [["chart_form"]]],
  ['<chart>{"mark":"pie","x":"a"}\n\na,b</chart>', [["chart_form", "mark"]]],
  ['<chart>{"mark":"bar"}\n\na<b>a</b></chart>', [["chart_form"]]],
  ['<p style="float:left">a</p>', [["style_unknown", "float"]]],
  ['<p style="display:contents">a</p>', [["style_value", "display"]]],
  ['<div><p style="position:absolute;left:4px">a</p></div>', [["place_unknown"]]],
  ['<p>a <span style="display:inline-block;width:20px">b</span></p>', [["words_box"]]],
  ['<ul><li style="width:4px">a</li></ul>', [["style_value", "width"]]],
  ['<ul><li style="margin-bottom:4px">a</li><li>b</li><li>c</li></ul>', [["style_value", "margin"]]],
  ['<table><tr><td style="opacity:.5">a</td></tr></table>', [["style_value", "opacity"]]],
  ['<img src="file:dusk" alt="" style="float:left">', [["style_unknown", "float"]]],
  ['<table style="float:left"><tr><td>a</td></tr></table>', [["style_unknown", "float"]]],
  ['<table><tr><td style="float:left">a</td></tr></table>', [["style_unknown", "float"]]],
  ['<chart style="float:left">{"mark":"bar"}\n\na</chart>', [["style_unknown", "float"]]],
  ["<table>x</table>", [["tag_unknown"]]],
  ['<table><tr><td colspan="x">a</td></tr></table>', [["attribute_value", "colspan"]]],
  ["<table><tr><td><p>a<img src='file:dusk' alt=''></p></td></tr></table>", [["cell_box"]]],
  ['<p>a</p><aside><img src="file:dusk" alt=""></aside>', [["words_box"]]],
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

test("[DECK-3] a line to nothing is refused with the ids that the HTML gives, thirty at most", () => {
  const ids = Array.from({ length: 31 }, (_, at) => `p${String(at)}`);
  const html = `<section>${ids.map((id) => `<p id="${id}">a</p>`).join("")}\n<line from="1,2" to="none"></section>`;
  expect(refused(html)).toEqual([`line 2, column 18, <line>: No element has the id "none". There are: ${ids.slice(0, 30).join(", ")}`]);
});

const noMoreIds = (): string => {
  throw new Error("no more ids");
};

test("[DECK-3] an error that is not about the HTML is none of its faults", () => {
  expect(() => refused("<section><p>a</p></section>", { newId: noMoreIds })).toThrow("no more ids");
});

/** What is wrong with a page whose slides are not as they should be. */
const PAGES: readonly (readonly [html: string, code: string, property: string | undefined])[] = [
  ["x<section></section>", "text_loose", undefined],
  ["<section></section><canvas></canvas>", "tag_unknown", undefined],
  ['<section style="float:left"></section>', "style_unknown", "float"],
  ['<section style="width:100px"></section>', "style_value", "width"],
];

test.for(PAGES)("[DECK-3] the page %s is refused with a code", ([html, code, property]) => {
  expect(faultsOf(html).map((fault) => [fault.code, fault.property])).toEqual([[code, property]]);
});

test("[DECK-3] a slide among the elements of one is refused with where to put it", () => {
  expect(refused("<p>a</p><section><p>b</p></section>", { as: "elements" })).toEqual([
    "line 1, column 9, <section>: <section> is a slide, and these go on one. Send what is in it, or put it beside a slide or in the deck",
  ]);
});
