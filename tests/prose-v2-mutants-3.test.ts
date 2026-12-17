import { drawingOf, escaped, labelsOf, SVG_ELEMENTS, type Label } from "@agentpages/prose";
import { expect, test } from "vitest";

const HINT = `The elements allowed: ${SVG_ELEMENTS.join(", ")}.`;

const labelsIn = (svg: string): Label[] => {
  const parsed = drawingOf(svg);
  return "ok" in parsed ? labelsOf(parsed.ok) : [];
};

test("[DOC-49] [PROSE-53] xml escaping replaces ampersands, angle brackets, and double quotes", () => {
  expect(escaped('a&b<c>d"e')).toBe("a&amp;b&lt;c&gt;d&quot;e");
});

test("[DOC-49] [DOC-50] [PROSE-53] xml parser decodes named, decimal, and hex entities and rejects malformed ones with exact columns", () => {
  expect(labelsIn('<svg><text id="a">&#65;&#x42;&#X43;&#x2a;&lt;&gt;&amp;&quot;&apos;</text></svg>')).toStrictEqual([
    { id: "a", text: `ABC*<>&"'`, from: 18, to: 66 },
  ]);
  expect(drawingOf("<svg><text>ab&bogus;</text></svg>")).toStrictEqual({
    errors: ["At line 1, column 14: &bogus; is no entity of XML: &lt; &gt; &amp; &quot; &apos; or a number."],
  });
  expect(drawingOf("<svg><text>a & b</text></svg>")).toStrictEqual({
    errors: ["At line 1, column 14: Write & as &amp;."],
  });
  expect(drawingOf("<svg><text>&#x41z;</text></svg>")).toStrictEqual({
    errors: ["At line 1, column 12: &#x41z; is no entity of XML: &lt; &gt; &amp; &quot; &apos; or a number."],
  });
  expect(drawingOf("<svg><text>&foo#x41;</text></svg>")).toStrictEqual({
    errors: ["At line 1, column 12: &foo#x41; is no entity of XML: &lt; &gt; &amp; &quot; &apos; or a number."],
  });
  expect(drawingOf("<svg><text>&#65z;</text></svg>")).toStrictEqual({
    errors: ["At line 1, column 12: &#65z; is no entity of XML: &lt; &gt; &amp; &quot; &apos; or a number."],
  });
  expect(drawingOf("<svg><text>&foo#65;</text></svg>")).toStrictEqual({
    errors: ["At line 1, column 12: &foo#65; is no entity of XML: &lt; &gt; &amp; &quot; &apos; or a number."],
  });
});

test("[DOC-49] [DOC-51] [PROSE-53] xml parser handles prologs, comments, dotted tags, and exact syntax errors", () => {
  expect(drawingOf('<?xml version="1.0"?><svg  width ="1" height=\'12\'><!--a b\nc--><!--d--><rect/></svg> <!--e f\ng--> ')).toMatchObject({
    ok: { name: "svg" },
  });
  expect(drawingOf("<!-- lead --><svg/>")).toMatchObject({ ok: { name: "svg" } });
  expect(drawingOf("  <svg/>")).toMatchObject({ ok: { name: "svg" } });
  expect(drawingOf('<svg width="1" width="2"/>')).toStrictEqual({
    errors: ["At line 1, column 25: width is given twice."],
  });
  expect(drawingOf("<svg>hello")).toStrictEqual({
    errors: ["At line 1, column 11: <svg> is never closed."],
  });
  expect(drawingOf("<svg><a.b></a.b></svg>")).toStrictEqual({
    errors: ["At line 1, column 6: <a.b> is no element a drawing may have.", HINT],
  });
  expect(drawingOf("hello")).toStrictEqual({
    errors: ["At line 1, column 1: A tag should start here."],
  });
  expect(drawingOf("<!DOCTYPE svg><svg/>")).toStrictEqual({
    errors: ["At line 1, column 2: Only elements are allowed here, such as <g>: no !DOCTYPE ."],
  });
  expect(drawingOf("<svg width=10/>")).toStrictEqual({
    errors: ['At line 1, column 5: <svg> has a broken attribute: write name="value".'],
  });
  expect(drawingOf("<svg/><g/>")).toStrictEqual({
    errors: ["At line 1, column 7: Nothing may follow the outer element."],
  });
  expect(drawingOf("<svg>\n<g>\n    <script/>\n</g>\n</svg>")).toStrictEqual({
    errors: ["At line 3, column 5: <script> is no element a drawing may have.", HINT],
  });
});

test("[DOC-49] [DOC-51] [PROSE-53] svg drawing check validates links, urls, and rethrows non-xml errors", () => {
  expect(drawingOf(`<svg><rect fill="url(#g)" aria-label="https://a.test/x"/><use href="  #g"/><use xlink:href="#g"/><use href="   "/></svg>`)).toMatchObject({
    ok: { name: "svg" },
  });
  expect(drawingOf('<svg><use href="  https://a.test/x"/></svg>')).toStrictEqual({
    errors: ['At line 1, column 6: href="  https://a.test/x" leads outside the drawing: only #id.'],
  });
  expect(drawingOf('<svg><use xlink:href="https://a.test/x"/></svg>')).toStrictEqual({
    errors: ['At line 1, column 6: xlink:href="https://a.test/x" leads outside the drawing: only #id.'],
  });
  expect(drawingOf(`<svg><rect fill="URL(  'https://a.test/x')"/></svg>`)).toStrictEqual({
    errors: [`At line 1, column 6: fill="URL(  'https://a.test/x')" leads outside the drawing: only #id.`],
  });
  expect(drawingOf('<svg><use href="#a url(http://x)"/></svg>')).toStrictEqual({
    errors: ['At line 1, column 6: href="#a url(http://x)" leads outside the drawing: only #id.'],
  });
  expect(drawingOf('<svg><use href="#a url(#b)"/></svg>')).toMatchObject({ ok: { name: "svg" } });
  expect(drawingOf('<svg opacity="1" font-size="12" offset="0" refY="1"/>')).toMatchObject({ ok: { name: "svg" } });
  expect(() => drawingOf("<svg><text>&#x110000;</text></svg>")).toThrow(RangeError);
});

test("[DOC-49] [DOC-51] [PROSE-53] svg drawing check enforces outer svg tag, caps errors at five, and adds element hint only when needed", () => {
  expect(drawingOf("<g/>")).toStrictEqual({
    errors: ["At line 1, column 1: The outer element is not <svg>."],
  });
  expect(drawingOf("<div/>")).toStrictEqual({
    errors: [
      "At line 1, column 1: The outer element is not <svg>.",
      "At line 1, column 1: <div> is no element a drawing may have.",
      HINT,
    ],
  });
  expect(drawingOf('<svg a="1" b="2" c="3" k="4" m="5" n="6"/>')).toStrictEqual({
    errors: [
      "At line 1, column 1: a= is not allowed in a drawing.",
      "At line 1, column 1: b= is not allowed in a drawing.",
      "At line 1, column 1: c= is not allowed in a drawing.",
      "At line 1, column 1: k= is not allowed in a drawing.",
      "At line 1, column 1: m= is not allowed in a drawing.",
    ],
  });
  expect(drawingOf("<svg><a/><b/><c/><d/><e/><f/></svg>")).toStrictEqual({
    errors: [
      "At line 1, column 6: <a> is no element a drawing may have.",
      "At line 1, column 10: <b> is no element a drawing may have.",
      "At line 1, column 14: <c> is no element a drawing may have.",
      "At line 1, column 18: <d> is no element a drawing may have.",
      "At line 1, column 22: <e> is no element a drawing may have.",
      HINT,
    ],
  });
});

test("[DOC-49] [DOC-50] labelsOf finds only leaf text elements with an id and recurses into nested elements", () => {
  const svg = [
    "<svg>loose",
    '<title id="t">Title</title>',
    "<text>No id</text>",
    '<text id="empty"></text>',
    '<text id="nested"><tspan>Inner</tspan></text>',
    '<text id="mixed">Before<tspan>After</tspan></text>',
    '<g><text x="1" id="deep">Deep</text></g>',
    '<text id="outer"><text id="inner">In</text></text>',
    "</svg>",
  ].join("");

  expect(labelsIn(svg)).toStrictEqual([
    { id: "deep", text: "Deep", from: svg.indexOf("Deep"), to: svg.indexOf("Deep") + 4 },
    { id: "inner", text: "In", from: svg.indexOf(">In<") + 1, to: svg.indexOf(">In<") + 3 },
  ]);
});
