import { expect, test } from "vitest";
import { copied, editing, idsIn, page, paste, press, selectAll, selectBlock } from "../support/doc-editor.ts";
import { blockIn, saved, shown } from "../support/doc-session.ts";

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
  ["headings of every level", "<h1>a</h1><h2>b</h2><h3>c</h3><h4>d</h4><h6>e</h6>", ["# a", "## b", "### c", "### d", "### e|"]],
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
  ["no controls", "<p>a<button>Copy</button><select><option>no</option></select><textarea>no</textarea></p><script>no()</script><style>no{}</style>", ["a|"]],
])("pasting brings %s", (_name, ...[html, lines]) => {
  expect(pasted(html)).toStrictEqual(lines);
});

const contentAfter = (html: string): unknown => {
  const editor = editing(["x", "|"]);
  paste(editor, { html });
  return blockIn(editor, "b2")?.data.content;
};

test.each<[string, unknown]>([
  ["<b>a</b>", { bold: true }],
  ["<strong>a</strong>", { bold: true }],
  ["<span style='font-weight: bold'>a</span>", { bold: true }],
  ["<span style='font-weight: 700'>a</span>", { bold: true }],
  ["<span style='font-weight: 400'>a</span>", {}],
  ["<b style='font-weight:normal'>a</b>", {}],
  ["<i>a</i>", { italic: true }],
  ["<em>a</em>", { italic: true }],
  ["<span style='font-style: italic'>a</span>", { italic: true }],
  ["<code>a</code>", { code: true }],
  ["<kbd>a</kbd>", { code: true }],
  ["<samp>a</samp>", { code: true }],
  ["<a href='https://a.test/b?c=d'>a</a>", { link: "https://a.test/b?c=d" }],
  ["<a href='mailto:a@a.test'>a</a>", { link: "mailto:a@a.test" }],
  ["<a href='javascript:alert(1)'>a</a>", {}],
  ["<a href='/a'>a</a>", {}],
  ["<a>a</a>", {}],
  ["<u>a</u>", {}],
])("pasting %s keeps what the document can hold", (html, marks) => {
  expect(contentAfter(`<p>${html}</p>`)).toStrictEqual([Object.assign({ text: "a" }, marks)]);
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

test("pasting what holds no text changes nothing", async () => {
  const editor = editing(["a|b|"]);
  paste(editor, { html: "<img src='https://a.test/i.png'>" });

  expect(page(editor)).toStrictEqual(["a|b|"]);
  expect(await saved(editor)).toStrictEqual([]);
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

test("pasting an address makes what is selected a link, or is one", () => {
  const [selected, empty] = [editing(["a|b|"]), editing(["a|"])];
  paste(selected, { text: "https://a.test" });
  paste(empty, { text: " https://a.test\n" });

  expect(blockIn(selected, "b1")?.data.content).toStrictEqual([{ text: "a" }, { text: "b", link: "https://a.test" }]);
  expect(blockIn(empty, "b1")?.data.content).toStrictEqual([{ text: "a" }, { text: "https://a.test", link: "https://a.test" }]);
});

test.each(["see https://a.test", "https://a.test and more", "https://a.test\nhttps://b.test", "javascript:alert(1)"])("%j is no address", (text) => {
  const editor = editing(["a|b|"]);
  paste(editor, { text });

  expect(JSON.stringify(editor.session.editor().doc)).not.toContain("link");
});

test("pasting an address on a divider replaces it", () => {
  const editor = editing(["a", "---"]);
  selectBlock(editor, 1);
  paste(editor, { text: "https://a.test" });

  expect(page(editor)).toStrictEqual(["a", "https://a.test|"]);
});

const DOCUMENT = ["# a  b", "- c", "  1. d\\n e", "> f", "$ g\\n\\th", "---", "i"];

test("what is copied from a document is pasted as it was, as new blocks", () => {
  const editor = editing([...DOCUMENT, "|"]);
  selectAll(editor);
  const html = copied(editor);
  const other = editing(["|"]);
  paste(other, { html });

  expect(page(other).slice(0, DOCUMENT.length)).toStrictEqual(DOCUMENT);
  expect(idsIn(other).join()).not.toMatch(/b[2-9]/u);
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
  `<p data-agentpages-doc="blocks/b1" data-depth="x">a</p>`,
  `<p data-agentpages-doc="blocks/b1" data-depth="-7">a</p>`,
  `<li data-agentpages-doc="blocks/b1" data-depth="1e999" data-list="javascript">a</li>`,
  `<h1 data-agentpages-doc="blocks/b1" id="b1">a</h1>`,
])("what a page made up is pasted as text: %s", (html) => {
  const editor = editing(["x", "y|"]);
  paste(editor, { html });

  expect(shown(editor)).toStrictEqual(["b1: x", "b2: ya"]);
});

test("a paste is undone at once", () => {
  const editor = editing(["a|"]);
  paste(editor, { html: "<h1>b</h1><p>c</p>" });
  press(editor, "Ctrl-z");

  expect(page(editor)).toStrictEqual(["a|"]);
});
