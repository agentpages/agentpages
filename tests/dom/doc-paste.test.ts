import { expect, onTestFinished, test, vi } from "vitest";
import { copied, editing, idsIn, page, paste, press, selectAll, selectBlock, spansOf } from "../support/doc-editor.ts";

const pasted = (html: string, into = ["|"]): string[] => {
  const editor = editing(["x", ...into]);
  paste(editor, { html, text: "the same as text" });
  return page(editor).slice(1);
};

const GOOGLE_DOCS = `<meta charset='utf-8'><b style="font-weight:normal;" id="docs-internal-guid-1"><h1 dir="ltr"><span style="font-weight:400;white-space:pre-wrap;">Plan</span></h1><br />
<ul style="margin-top:0"><li dir="ltr" aria-level="1"><p dir="ltr" role="presentation"><span style="font-weight:700;font-style:normal;">one</span></p></li>
<ul><li dir="ltr" aria-level="2"><p dir="ltr"><span>two</span></p></li></ul></ul></b><br class="Apple-interchange-newline">`;

const WIKI = `<html>
<body>
<!--StartFragment--><h2 id="b9">A
   heading</h2>
<p>
  Some <b>bold</b>
  and <a href="/wiki/Relative">relative</a> text.&nbsp;
</p>
<!--EndFragment-->
</body>
</html>`;

test.each<[string, string, string[]]>([
  ["headings of every level", "<h1>a</h1><h2>b</h2><h3>c</h3><h4>d</h4><h6>e</h6>", ["# a", "## b", "### c", "#### d", "###### e|"]],
  ["a list within a list", "<ul><li>a<ol><li>b</li><li>c<ul><li>d</li></ul></li></ol></li><li>e</li></ul>", ["- a", "  1. b", "  1. c", "    - d", "- e|"]],
  ["a list as it is written in a page", "<ul>\n  <li>a\n    <ul>\n      <li>b</li>\n    </ul>\n  </li>\n</ul>", ["- a", "  - b|"]],
  ["items that hold paragraphs", "<ol><li><p>a</p><p>more</p></li><li><p>b</p></li></ol>", ["1. a", "  more", "1. b|"]],
  ["an item that is in no list", "<li>a</li>", ["- a|"]],
  ["a document of Google Docs", GOOGLE_DOCS, ["# Plan", "- one", "  - two|"]],
  ["a page of the web", WIKI, ["## A heading", "Some bold and relative text. |"]],
  ["quotes", "<blockquote><p>a</p>\n<p>b</p></blockquote><blockquote>c</blockquote>", ["> a", "> b", "> c|"]],
  ["code", "<p>a</p>\n<pre class='x'><code>if (a)<br>  b\n\n  c</code></pre>\n<p>d</p>", ["a", "$ if (a)\\n  b\\n\\n  c", "d|"]],
  ["dividers", "<p>a</p><hr><p>b</p>", ["a", "---", "b|"]],
  ["line breaks", "<p>a<br>b <br class='x'> c<br/>d<br></p>", ["a\\nb\\nc\\nd|"]],
  ["blocks without the spaces around their text", "<div>a</div><p> b </p><h2 class='x'> c </h2><div> <!-- a comment --> d</div>", ["a", "b", "## c", "d|"]],
  ["only code", "<pre>a</pre>", ["$ a|"]],
  ["only an item", "<ul><li>a</li></ul>", ["- a|"]],
  ["only a quote", "<blockquote>a</blockquote>", ["> a|"]],
  ["text in boxes", "<div>\n  a\n  <section> <div>b</div></section><article>c</article></div>", ["a", "b", "c|"]],
  ["a table, a paragraph for each row", "<table><tbody>\n<tr>\n<th>a</th>\n<th>b</th>\n</tr><tr><td>c</td><td>d</td></tr></tbody></table>", ["a\\tb", "c\\td|"]],
  ["a table of paragraphs", "<table><tr><td><p>a</p></td><td><p>b</p></td></tr></table>", ["a", "b|"]],
  ["what it does not know, as paragraphs", "<custom-element>a</custom-element><p>b</p><figure><svg><text>no</text></svg><figcaption>c</figcaption></figure>", ["a", "b", "c|"]],
  ["tasks", "<ul><li><input type=checkbox>a</li><li><label><input type=checkbox checked> b</label></li></ul>", ["[ ] a", "[x] b|"]],
  ["no controls", "<p>a<button>Copy</button><select><option>no</option></select><textarea>no</textarea></p><script>no()</script><style>no{}</style>", ["a|"]],
])("pasting brings %s", (_name, ...[html, lines]) => {
  expect(pasted(html)).toStrictEqual(lines);
});

test.each<[string, string[]]>([
  ["<b>a</b>", ["bold"]],
  ["<strong>a</strong>", ["bold"]],
  ["<span style='font-weight: bold'>a</span>", ["bold"]],
  ["<span style='font-weight: 700'>a</span>", ["bold"]],
  ["<span style='font-weight: 400'>a</span>", []],
  ["<b style='font-weight:normal'>a</b>", []],
  ["<i>a</i>", ["italic"]],
  ["<em>a</em>", ["italic"]],
  ["<span style='font-style: italic'>a</span>", ["italic"]],
  ["<code>a</code>", ["code"]],
  ["<kbd>a</kbd>", ["code"]],
  ["<samp>a</samp>", ["code"]],
  ["<a href='https://a.test/b?c=d'>a</a>", ["https://a.test/b?c=d"]],
  ["<a href='mailto:a@a.test'>a</a>", ["mailto:a@a.test"]],
  ["<a href='javascript:alert(1)'>a</a>", []],
  ["<a href='/a'>a</a>", []],
  ["<a>a</a>", []],
  ["<s>a</s>", ["strike"]],
  ["<del>a</del>", ["strike"]],
  ["<span style='text-decoration: line-through'>a</span>", ["strike"]],
  ["<u>a</u>", []],
])("pasting %s keeps what the document can hold", (html, marks) => {
  const editor = editing(["x", "|"]);
  paste(editor, { html: `<p>${html}</p>` });

  expect(spansOf(editor, 1)).toStrictEqual([["a", ...marks]]);
});

/** What a paste makes of a page: the attributes of its blocks. */
const attrsAfter = (html: string): Record<string, unknown>[] => {
  const editor = editing(["x", "|"]);
  paste(editor, { html });
  return editor.view.state.doc.children.slice(1).map(({ attrs }) => attrs);
};

test.each<[string, string, (number | null)[]]>([
  ["a list", "<ol><li>a</li><li>b</li></ol>", [null, null]],
  ["a list that starts elsewhere", "<ol start=12><li>a</li><li>b</li></ol>", [12, null]],
  ["a list of paragraphs that starts elsewhere", "<ol start=3><li><p>a</p></li><li><p>b</p></li></ol>", [3, null]],
  ["a list that starts at no number", "<ol start='3x'><li>a</li></ol>", [null]],
])("pasting %s keeps the number of its first item", (_name, ...[html, starts]) => {
  expect(attrsAfter(html).map(({ start }) => start)).toStrictEqual(starts);
});

test.each<[string, string]>([
  ["<pre><code class='hljs language-ts x'>a</code></pre>", "ts"],
  ["<pre><code class='line'>a</code><code class='language-ts'>b</code></pre>", "ts"],
  ["<pre><code>a</code></pre>", ""],
  ["<pre>a</pre>", ""],
  ["<pre data-block='b1' data-kind='code' data-language='js'><code>a</code></pre>", "js"],
  ["<pre data-block='b1' data-kind='code'><code>a</code></pre>", ""],
])("pasting %s keeps the language of the code", (html, language) => {
  expect(attrsAfter(html)).toMatchObject([{ kind: "code", language }]);
});

test("a block that says a kind no document has is read as its element", () => {
  expect(pasted("<h2 data-block='b1' data-kind='made up'>a</h2>")).toStrictEqual(["## a|"]);
});

test("a list that starts elsewhere is copied as it is", () => {
  const editor = editing(["|"]);
  paste(editor, { html: "<ol start=4><li>a</li></ol>" });
  selectAll(editor);

  expect(attrsAfter(copied(editor))).toMatchObject([{ kind: "ordered", start: 4 }]);
});

test("code is pasted without style, be it empty", () => {
  const editor = editing(["x", "|"]);
  paste(editor, { html: "<pre>a<b>b</b></pre><pre></pre><p>c</p>" });

  expect([page(editor), spansOf(editor, 1)]).toStrictEqual([["x", "$ ab", "$ ", "c|"], [["ab"]]]);
});

test("the lines of text from any system are lines of code", () => {
  const editor = editing(["$ |"]);
  paste(editor, { text: "a\r\nb\rc" });

  expect(page(editor)).toStrictEqual(["$ a\\nb\\nc|"]);
});

test("a link is copied with its address, and opens beside the page it is pasted in", () => {
  const editor = editing(["a|b|"]);
  paste(editor, { text: "https://a.test" });

  expect(copied(editor)).toContain('<a href="https://a.test" target="_blank" rel="noopener noreferrer">b</a>');
});

test("what is copied is a line of text for each block", () => {
  const editor = editing(["# a", "b"]);
  selectAll(editor);

  expect(copied(editor, "text/plain")).toBe("a\nb");
});

test("a pending block that does not say what is coming is pasted as one", () => {
  expect(attrsAfter("<div data-block='b1' data-kind='pending'>a</div>")).toMatchObject([{ intent: "" }]);
});

test("pasting text goes on in the block the cursor is in, and replaces what is selected", () => {
  expect(pasted("<span>b</span>", ["- a|x|c"])).toStrictEqual(["- ab|c"]);
  expect(pasted("<p>b</p><p>c</p>", ["- a|d"])).toStrictEqual(["- ab", "c|d"]);
});

test("pasted blocks are nested where the cursor is", () => {
  expect(pasted("<ul><li>b<ul><li>c</li></ul></li></ul>", ["- a", "  - |", "d"])).toStrictEqual(["- a", "  - b", "    - c|", "d"]);
});

test("pasting on a divider replaces it, as deep as it was", () => {
  const editor = editing(["a", "  ---", "c"]);
  selectBlock(editor, 1);
  paste(editor, { html: "<p>b</p>" });

  expect(page(editor)).toStrictEqual(["a", "  b|", "c"]);
});

test("pasting what holds no text changes nothing", () => {
  const editor = editing(["a|b|"]);
  paste(editor, { html: "<img src='https://a.test/i.png'>" });

  expect(page(editor)).toStrictEqual(["a|b|"]);
  expect(editor.sent).toStrictEqual([]);
});

test("text becomes a paragraph for each line, spaces and all", () => {
  const editor = editing(["x", "|"]);
  paste(editor, { text: "a\r\n  b  c\n\nd" });

  expect(page(editor)).toStrictEqual(["x", "a", "  b  c", "d|"]);
});

test("into code only text is pasted, as it is", () => {
  const editor = editing(["x", "  $ a|"]);
  paste(editor, { html: "<b>no</b>", text: "\n  https://a.test\n" });
  const code = page(editor);
  paste(editor, { html: "<b>no</b>", text: "https://a.test" });

  expect(code).toStrictEqual(["x", "  $ a\\n  https://a.test\\n|"]);
  expect(page(editor)).toStrictEqual(["x", "  $ a\\n  https://a.test\\nhttps://a.test|"]);
});

test("into code a program pastes text without a clipboard", () => {
  vi.stubGlobal("ClipboardEvent", class extends Event { clipboardData = null; });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const editor = editing(["$ a|"]);

  expect(editor.view.pasteText("b")).toBe(true);
  expect(page(editor)).toStrictEqual(["$ ab|"]);
});

test("pasting an address makes what is selected a link, or is one", () => {
  const [selected, empty] = [editing(["a|b|"]), editing(["a|"])];
  paste(selected, { text: "https://a.test" });
  paste(empty, { text: " https://a.test\n" });

  expect(spansOf(selected, 0)).toStrictEqual([["a"], ["b", "https://a.test"]]);
  expect(spansOf(empty, 0)).toStrictEqual([["a"], ["https://a.test", "https://a.test"]]);
});

test.each(["see https://a.test", "https://a.test and more", "https://a.test\nhttps://b.test", "javascript:alert(1)", "#anchor"])("%j is no address", (text) => {
  const editor = editing(["a|b|"]);
  paste(editor, { text });

  expect(JSON.stringify(editor.view.state.doc)).not.toContain("link");
});

test("pasting an address on a divider replaces it", () => {
  const editor = editing(["a", "---"]);
  selectBlock(editor, 1);
  paste(editor, { text: "https://a.test" });

  expect(page(editor)).toStrictEqual(["a", "https://a.test|"]);
});

const DOCUMENT = ["# a  b", "##### x", "[ ] t", "  [x] u", "::soon", "- c", "  1. d\\n e", "> f", "$ g\\n\\th", "---", "i"];

test("what is copied from a document is pasted as it was, as new blocks", () => {
  const editor = editing([...DOCUMENT, "|"]);
  selectAll(editor);
  const html = copied(editor);
  const other = editing(["|"]);
  paste(other, { html });

  expect(page(other).slice(0, DOCUMENT.length)).toStrictEqual(DOCUMENT);
  expect(idsIn(other).join()).not.toMatch(/\bb\d+\b/u);
});

test("what is copied from within a block is nested where it is pasted", () => {
  const editor = editing(["x", "  - |a", "    - b|"]);
  const html = copied(editor);
  const other = editing(["z", "|"]);
  paste(other, { html });

  expect(page(other)).toStrictEqual(["z", "- a", "  - b|"]);
});

test("the name of ProseMirror's own attribute is never read, even where it is text", () => {
  expect(pasted("<p>data-pm-slice</p>")).toStrictEqual(["data-pm slice|"]);
});

test("some text of one block is pasted into another", () => {
  const editor = editing(["# a| b |c", "x"]);
  const html = copied(editor);
  const other = editing(["- d|e"]);
  paste(other, { html });

  expect(page(other)).toStrictEqual(["- d b |e"]);
});

test.each([
  `<p data-pm-slice='1 1 ["heading",{"level":"<"}]'>a</p>`,
  `<p DATA-PM-SLICE='1 1 ["paragraph",{"id":"b1","depth":"x"}]'>a</p>`,
  `<p data-block="b1" data-kind="paragraph" data-depth="x">a</p>`,
  `<p data-block="b1" data-kind="made up" data-depth="-7">a</p>`,
  `<li data-block="b1" data-depth="1e999" data-kind="javascript">a</li>`,
  `<h1 data-block="b1" id="b1">a</h1>`,
])("what a page made up is pasted as text: %s", (html) => {
  const editor = editing(["x", "y|"]);
  paste(editor, { html });

  expect([page(editor), idsIn(editor)]).toStrictEqual([["x", "ya|"], ["b1", "b2"]]);
});

test("a paste is undone at once", () => {
  const editor = editing(["a|"]);
  paste(editor, { html: "<h1>b</h1><p>c</p>" });
  press(editor, "Ctrl-z");

  expect(page(editor)).toStrictEqual(["a|"]);
});
