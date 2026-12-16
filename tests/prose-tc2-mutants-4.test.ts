import { printMarkdown, schema } from "@agentpages/prose";
import type { Mark, Node } from "prosemirror-model";
import { expect, test } from "vitest";
import { stepsOf } from "./support/steps.ts";

const BOLD = schema.mark("bold");
const ITALIC = schema.mark("italic");
const STRIKE = schema.mark("strike");
const CODE = schema.mark("code");
const UNDERLINE = schema.mark("underline");
const RED = schema.mark("color", { color: "red" });
const YELLOW_HL = schema.mark("highlight", { color: "yellow" });
const RED_HL = schema.mark("highlight", { color: "red" });
const DATE = schema.nodes.date.create({ day: "2026-01-01" });
const NOTE = schema.nodes.footnote.create({ note: "1" });

const link = (href: string): Mark => schema.mark("link", { href });
const txt = (value: string, marks?: readonly Mark[]): Node => schema.text(value, marks);
const para = (spans: readonly Node[]): Node => schema.nodes.textblock.create({}, spans);

const run = (block: Node): { out: string; steps: number } => {
  let out = "";
  const steps = stepsOf(() => {
    out = printMarkdown([block]);
  });
  return { out, steps };
};

test.each<string>([
  "hello world",
  "2 * 3",
  "snake_case",
  "café_é",
  "a_1",
  "a~b",
  "a~1",
  "a~ b",
  "[ok] here",
  "a: [c] d",
  "!ok",
  "a < 2",
  "a <2",
  "a <= 2",
  "a & b",
  "a &x b",
  "a: b",
  "ww.a.io",
  "a @ b",
  "#word",
  "a # b",
  "a > b",
  "+1",
  "-1",
  "++",
  "a + b",
  "a - b",
  ":a",
  "a :: b",
  "1.a",
  "a. item",
  "a 1. b",
  "[a] b",
  "[x]a",
  "a [x] b",
  "hello#",
  "hello #a",
])("[PROSE-16] [PROSE-44] plain text %j takes the fast path", (value) => {
  const { out, steps } = run(para([txt(value)]));

  expect(out).toBe(value);
  expect(steps).toBeLessThan(200);
});

test.each<[string, string]>([
  ["a\\b", "a\\b"],
  ["a`b", "a`b"],
  ["a\u0001b", "a\u0001b"],
  ["a\tb", "a\tb"],
  ["a *b", "a *b"],
  ["a* b", "a* b"],
  ["a_ b", "a_ b"],
  ["a _b", "a _b"],
  ["~a", "~a"],
  ["a~!", "a~!"],
  ["[^1]", "[^1]"],
  ["a](b)", "a](b)"],
  ["a][b]", "a][b]"],
  ["a]:b", "a]:b"],
  ["a]{b", "a]{b"],
  ["a]", "a]"],
  [":date[x]", "\\:date\\[x]"],
  ["wow!", "wow!"],
  ["a<b", "a<b"],
  ["a&#1;b", "a\\&#1;b"],
  ["a&amp;b", "a\\&amp;b"],
  ["a&end", "a&end"],
  ["http:/a", "http:/a"],
  ["www.a.io", "www\\.a.io"],
  ["WWW.a.io", "WWW\\.a.io"],
  ["@me", "@me"],
  ["a@b.io", "a\\@b.io"],
  [" hello", "hello"],
  ["# hello", "\\# hello"],
  ["## hello", "\\## hello"],
  ["#", "\\#"],
  ["##", "\\##"],
  ["> hello", "\\> hello"],
  [">", "\\>"],
  ["+ item", "\\+ item"],
  ["- item", "\\- item"],
  ["+", "\\+"],
  ["-", "\\-"],
  ["--", "\\--"],
  ["+-", "+-"],
  [":: note", ":: note"],
  ["1. item", "1\\. item"],
  ["12) item", "12\\) item"],
  ["1.", "1\\."],
  ["1)", "1\\)"],
  ["[ ] todo", "[ ] todo"],
  ["[x] done", "[x] done"],
  ["[X] done", "[X] done"],
  ["[ ]", "[ ]"],
  ["[x]", "[x]"],
  ["hello ", "hello"],
  ["hello #", "hello #"],
  ["hello ##", "hello ##"],
])("[PROSE-16] [PROSE-44] special plain text %j falls back to printer", (value, expected) => {
  const { out, steps } = run(para([txt(value)]));

  expect(out).toBe(expected);
  expect(steps).toBeGreaterThan(300);
});

test.each<[string, [readonly Node[], string]]>([
  ["bold", [[txt("hi", [BOLD])], "**hi**"]],
  ["italic", [[txt("hi", [ITALIC])], "*hi*"]],
  ["strike", [[txt("hi", [STRIKE])], "~~hi~~"]],
  ["code", [[txt("x + y", [CODE])], "`x + y`"]],
  ["code with sign", [[txt("*a*", [CODE])], "`*a*`"]],
  ["underline", [[txt("hi", [UNDERLINE])], "<u>hi</u>"]],
  ["color", [[txt("hi", [RED])], '<font color="red">hi</font>']],
  ["default highlight", [[txt("hi", [YELLOW_HL])], "<mark>hi</mark>"]],
  ["colored highlight", [[txt("hi", [RED_HL])], '<mark color="red">hi</mark>']],
  ["bold italic", [[txt("hi", [BOLD, ITALIC])], "**_hi_**"]],
  ["bold code with sign", [[txt("*a*", [BOLD, CODE])], "**`*a*`**"]],
  ["bold interior space", [[txt("hello world", [BOLD])], "**hello world**"]],
  ["bold letter edges", [[txt("foo"), txt("bar", [BOLD]), txt("baz")], "foo**bar**baz"]],
  ["bold digit edges", [[txt("foo"), txt("1", [BOLD]), txt("baz")], "foo**1**baz"]],
  ["bold punct alone", [[txt("%", [BOLD])], "**%**"]],
  ["bold punct spaced", [[txt("ab "), txt("%", [BOLD]), txt(" c")], "ab **%** c"]],
  ["nested link bold punct", [[txt("x"), txt("%", [link("https://a.io"), BOLD]), txt("y")], "x[**%**](https://a.io)y"]],
  ["https link", [[txt("click", [link("https://a.io")])], "[click](https://a.io)"]],
  ["http link", [[txt("click", [link("http://a.io")])], "[click](http://a.io)"]],
  ["bare https", [[txt("https://a.io", [link("https://a.io")])], "https://a.io"]],
  ["bare http", [[txt("http://a.io", [link("http://a.io")])], "http://a.io"]],
  ["bare path", [[txt("https://a-1.b-2.io/foo_bar.1/baz", [link("https://a-1.b-2.io/foo_bar.1/baz")])], "https://a-1.b-2.io/foo_bar.1/baz"]],
  ["bare single path", [[txt("https://a.io/a", [link("https://a.io/a")])], "https://a.io/a"]],
  ["bare trailing slash", [[txt("https://a.io/a/", [link("https://a.io/a/")])], "https://a.io/a/"]],
  ["bare uppercase", [[txt("https://A.IO/Path", [link("https://A.IO/Path")])], "https://A.IO/Path"]],
  ["bare spaced", [[txt("see "), txt("https://a.io", [link("https://a.io")]), txt(" ok")], "see https://a.io ok"]],
  ["bare sentence dot", [[txt("https://a.io", [link("https://a.io")]), txt(".")], "https://a.io."]],
  ["bare dot space", [[txt("https://a.io", [link("https://a.io")]), txt("."), txt(" a")], "https://a.io. a"]],
  ["date chip", [[DATE], ":date[2026-01-01]"]],
  ["footnote atom", [[NOTE], "[^1]"]],
  ["atom then space paren", [[DATE, txt(" a(b)")], ":date[2026-01-01] a(b)"]],
  ["bold then paren", [[txt("a", [BOLD]), txt("(x)")], "**a**(x)"]],
  ["apart marks", [[txt("a", [BOLD]), txt(" "), txt("b", [ITALIC])], "**a** *b*"]],
  ["plain then bold", [[txt("a"), txt("b", [BOLD])], "a**b**"]],
  ["bare link then period then space", [[txt("https://a.test", [schema.marks.link.create({ href: "https://a.test" })]), txt("."), txt(" end")], "https://a.test. end"]],
])("[PROSE-16] [PROSE-44] %s takes the fast path", (_label, [spans, expected]) => {
  const { out, steps } = run(para(spans));

  expect(out).toBe(expected);
  expect(steps).toBeLessThan(200);
});

test.each<[string, [readonly Node[], string]]>([
  ["touching marks", [[txt("a", [BOLD]), txt("b", [ITALIC])], "**a**_b_"]],
  ["plain then touching marks", [[txt("a"), txt("b", [BOLD]), txt("c", [ITALIC])], "a**b**_c_"]],
  ["second span has sign", [[txt("a"), txt("b*c")], "ab*c"]],
  ["punct bold after letter", [[txt("a"), txt("%", [BOLD]), txt(" "), txt("b")], "&#x61;**%** b"]],
  ["punct start after letter", [[txt("x"), txt("%a", [BOLD]), txt(" y")], "&#x78;**%a** y"]],
  ["punct end before letter", [[txt("x "), txt("a%", [BOLD]), txt("y")], "x **a%**&#x79;"]],
  ["bold leading space", [[txt(" hi", [BOLD])], "**hi**"]],
  ["bold trailing space", [[txt("hi ", [BOLD])], "**hi**"]],
  ["code leading space", [[txt(" a", [CODE])], "` a`"]],
  ["code trailing space", [[txt("a ", [CODE])], "`a `"]],
  ["bold with sign", [[txt("*a*", [BOLD])], "**\\*a\\***"]],
  ["code with backtick", [[txt("a`b", [CODE])], "``a`b``"]],
  ["code with control", [[txt("a\u0001b", [CODE])], "`a\u0001b`"]],
  ["bold code with backtick", [[txt("a`b", [BOLD, CODE])], "**``a`b``**"]],
  ["link hash https", [[txt("click", [link("#https://a.io")])], "[click](#https://a.io)"]],
  ["link parens", [[txt("click", [link("https://a.io/(x)")])], "[click](https://a.io/\\(x\\))"]],
  ["link semicolon", [[txt("click", [link("https://a.io/a;b")])], "[click](https://a.io/a;b)"]],
  ["link backslash", [[txt("click", [link("https://a.io/a\\b")])], "[click](https://a.io/a\\b)"]],
  ["link angle", [[txt("click", [link("https://a.io/a<b")])], "[click](https://a.io/a<b)"]],
  ["link control", [[txt("click", [link("https://a.io/a\u0001b")])], "[click](<https://a.io/a\u0001b>)"]],
  ["link mailto", [[txt("click", [link("mailto:a@b.io")])], "[click](mailto\\:a@b.io)"]],
  ["link uppercase scheme", [[txt("click", [link("HTTPS://a.io")])], "[click](HTTPS://a.io)"]],
  ["link open bracket text", [[txt("a[b", [link("https://a.io")])], "[a\\[b](https://a.io)"]],
  ["link close bracket text", [[txt("a]b", [link("https://a.io")])], "[a\\]b](https://a.io)"]],
  ["bare link with extra mark", [[txt("https://a.io", [link("https://a.io"), BOLD])], "[**https://a.io**](https://a.io)"]],
  ["bare link after letter", [[txt("x"), txt("https://a.io", [link("https://a.io")])], "x[https://a.io](https://a.io)"]],
  ["bare hash https", [[txt("#https://a.io", [link("#https://a.io")])], "[#https://a.io](#https://a.io)"]],
  ["bare root slash", [[txt("https://a.io/", [link("https://a.io/")])], "https://a.io/"]],
  ["bare query", [[txt("https://a.io/path?", [link("https://a.io/path?")])], "[https://a.io/path?](https://a.io/path?)"]],
  ["bare no dot", [[txt("https://localhost", [link("https://localhost")])], "https://localhost"]],
  ["bare trailing dot", [[txt("https://a.io/foo.", [link("https://a.io/foo.")])], "[https://a.io/foo.](https://a.io/foo.)"]],
  ["bare followed by abc dot", [[txt("https://a.io", [link("https://a.io")]), txt("abc.")], "[https://a.io](https://a.io)abc."]],
  ["bare followed by dot letter", [[txt("a "), txt("https://a.io", [link("https://a.io")]), txt(".b")], "a [https://a.io](https://a.io).b"]],
  ["bare followed by dot bold", [[txt("https://a.io", [link("https://a.io")]), txt("."), txt("x", [BOLD])], "[https://a.io](https://a.io).**x**"]],
  ["marked atom", [[schema.nodes.date.create({ day: "2026-01-01" }, null, [BOLD])], "**:date[2026-01-01]**"]],
  ["atom taken paren", [[DATE, txt("(x)")], ":date[2026-01-01]\\(x)"]],
  ["atom taken bracket", [[DATE, txt("[x")], ":date[2026-01-01][x"]],
  ["atom taken brace", [[DATE, txt("{x}")], ":date[2026-01-01]{x}"]],
  ["atom taken colon", [[DATE, txt(":x")], ":date[2026-01-01]:x"]],
  ["bare checkbox at end", [[txt("[ ]")], "[ ]"]],
])("[PROSE-16] [PROSE-44] %s falls back to printer", (_label, [spans, expected]) => {
  const result = run(para(spans));
  expect([result.out, result.steps > 300]).toStrictEqual([expected, true]);
});

test("[PROSE-16] [PROSE-44] empty heading falls back without trailing space", () => {
  const { out, steps } = run(schema.nodes.textblock.create({ kind: "heading", level: 2 }));

  expect(out).toBe("##");
  expect(steps).toBeGreaterThan(50);
});
