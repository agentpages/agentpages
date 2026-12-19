import { expect, test } from "vitest";
import { wordsOf } from "../support/slides.ts";
import { viewThings } from "../support/slides-things.ts";
import { drawnFrom, drawnIn } from "../support/slides-view.ts";

const AS_WRITTEN = [
  "<p>a <b>b</b> <i>i</i> <u>u</u> <s>s</s> <code>c</code> <sup>2</sup><sub>3</sub></p>",
  "<p><b><i><u><s><code>all</code></s></u></i></b></p>",
  "<p>one<br>two</p>",
  "<p>one<br><br></p>",
  "<h1>t</h1><h2>u</h2><h3>v</h3>",
  '<p style="text-align: center;">middle</p>',
  '<p><span style="color: rgb(255, 0, 0);">red</span></p>',
  "<ul><li>a</li><li><b>b</b><ol><li>c</li></ol></li></ul>",
  '<ol><li style="color: rgb(255, 0, 0);">a</li></ol>',
  '<p lang="fr" dir="rtl">x</p>',
];

test.each(AS_WRITTEN)("[DECK-25] words are drawn as they were written: %s", async (html) => {
  expect(await drawnFrom(html)).toBe(html);
});

const CHANGED: Record<string, [html: string, drawn: string]> = {
  "a paragraph with nothing in it is the empty box that a browser shows": ["<p></p>", "<div></div>"],
  "a list is of its kind, with the lists in it": ["<ul><li>a<ol><li>b<ul><li>c</li></ul></li></ol></li></ul>", "<ul><li>a<ol><li>b<ul><li>c</li></ul></li></ol></li></ul>"],
  "each mark holds its own words": ["<p><b>x<sup>2</sup></b></p>", "<p><b>x</b><b><sup>2</sup></b></p>"],
  "code has a break for each of its lines": ["<pre>a\n  b</pre>", "<pre>a<br>  b</pre>"],
  "words in a flex row stand as one": ['<h1 style="display:flex">a</h1>', '<h1 style="display: flex;"><span>a</span></h1>'],
  "words in a grid stand as one": ['<h1 style="display:grid">a</h1>', '<h1 style="display: grid;"><span>a</span></h1>'],
  "links that stand side by side are two": ['<p><a href="https://b.test/">b</a><a href="https://c.test/">c</a></p>', '<p><a href="https://b.test/" rel="noopener"><span style="text-decoration: underline;">b</span></a><a href="https://c.test/" rel="noopener"><span style="text-decoration: underline;">c</span></a></p>'],
  "only links that stand together are one": ['<p><a href="https://a.test/">a</a> <a href="https://b.test/">b</a><a href="https://c.test/">c<i>d</i></a></p>', '<p><a href="https://a.test/" rel="noopener"><span style="text-decoration: underline;">a</span></a> <a href="https://b.test/" rel="noopener"><span style="text-decoration: underline;">b</span></a><a href="https://c.test/" rel="noopener"><span style="text-decoration: underline;">c</span><i style="text-decoration: underline;">d</i></a></p>'],
  "a link over two marks is one": ['<p>see <a href="https://a.test/">the <b>site</b></a></p>', '<p>see <a href="https://a.test/" rel="noopener"><span style="text-decoration: underline;">the </span><b style="text-decoration: underline;">site</b></a></p>'],
  "a link has the line that its look says": ['<p><a href="https://a.test/" style="text-decoration:none">a</a></p>', '<p><a href="https://a.test/" rel="noopener"><span style="text-decoration: none;">a</span></a></p>'],
  "a table has its heads, its cells over several others, and their looks": [
    '<table><tr><th>h</th><th colspan="2">i</th></tr><tr><td rowspan="2" style="color:#ff0000">a</td><td>b</td><td>c</td></tr><tr><td>d</td><td>e</td></tr></table>',
    '<table><tbody><tr><th>h</th><th colspan="2">i</th></tr><tr><td rowspan="2" style="color: rgb(255, 0, 0);">a</td><td>b</td><td>c</td></tr><tr><td>d</td><td>e</td></tr></tbody></table>',
  ],
};

test.each(Object.entries(CHANGED))("[DECK-25] %s", async (_title, [html, drawn]) => {
  expect(await drawnFrom(html)).toBe(drawn);
});

test("[DECK-25] a stored text without words, as an editor leaves one, is a line high", async () => {
  const { deck } = await viewThings([{ id: "a", kind: "text", set: { tag: "p" } }]);
  await deck.commit(wordsOf("a", { words: [] }));
  await deck.pass();

  expect(drawnIn(deck)).toBe("<p><br></p>");
});
