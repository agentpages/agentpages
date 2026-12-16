import { parseMarkdown, printMarkdown, schema } from "@agentpages/prose";
import * as fc from "fast-check";
import type { Mark, Node } from "prosemirror-model";
import { expect, test } from "vitest";

const KINDS = [{ kind: "paragraph" }, { kind: "heading", level: 2 }, { kind: "bullet" }, { kind: "ordered", start: 3 }, { kind: "check", checked: true }, { kind: "quote" }];

const printed = (attrs: object, spans: readonly Node[]): string => printMarkdown([schema.nodes.textblock.create(attrs, spans)]);

const BITS = ["word", "Two words", "é", "漢", "😀", "5%", "$", "1.", "3)", "#", "+", "-", "|", ":", "!", "?", "=", "~", "^", "'s", "“", "(", ")", "[x]", "[", "]", "{", "}", "&", "&amp;", "<", "<b>", "*", "**", "_", "~~", "\\", "`", "a_b", "https://a.io/b", "www.a.io", "a@b.io", ":date[2026-01-01]", "[^n]", " ", "  "];

const texts = fc.array(fc.constantFrom(...BITS), { minLength: 1, maxLength: 4 }).map((bits) => bits.join(""));

const MARKS = fc.constantFrom(
  ...["bold", "italic", "strike", "underline", "code"].map((name) => schema.mark(name)),
  ...["red", "yellow"].flatMap((color) => [schema.mark("color", { color }), schema.mark("highlight", { color })]),
  ...["https://a.io/b", "https://a.io/(c)", "mailto:a@b.io"].map((href) => schema.mark("link", { href })),
);

const marks = fc.array(MARKS, { maxLength: 4 }).map((some) => some.reduce<readonly Mark[]>((set, mark) => mark.addToSet(set), []));

const span = fc.oneof(
  { weight: 9, arbitrary: fc.tuple(texts, marks).map(([text, its]) => schema.text(text, its)) },
  { weight: 1, arbitrary: fc.constantFrom(schema.nodes.date.create({ day: "2026-01-02" }), schema.nodes.footnote.create({ note: "n" })) },
);

/** Two styles that touch, which only the long way writes. */
const TOUCHING = [schema.text("x", [schema.mark("underline")]), schema.text("y", [schema.mark("highlight", { color: "red" })])];

test("[PROSE-16] a line is written the same, whether its printer took the short way or the long one", () => {
  fc.assert(
    fc.property(fc.constantFrom(...KINDS), fc.array(span, { minLength: 1, maxLength: 4 }), (attrs, spans) => {
      const short = printed(attrs, [...spans, schema.text(" end")]);

      expect(printed(attrs, [...spans, schema.text(" end "), ...TOUCHING])).toBe(`${short} <u>x</u><mark color="red">y</mark>`);
    }),
    { numRuns: 3000, seed: 1 },
  );
});

const SIGNED = ["<b>", "</i>", "<u>x</u>", "a<b", "\\*", "\\a", "\\", "*a*", "_a_", "*a", "a*", "`a`", "`", "* a *", "**a**", "~~a~~", "[a](b)", "a[x]", "&amp;", "&", "snake_case", "#1", "word", "words, more.", "2 * 3", "https://a.io"];

const isReadAs = (text: string): boolean =>
  ["- ", "* "].every((bullet) => {
    const { blocks, notices } = parseMarkdown(bullet + text);
    return notices.length === 0 && blocks.length === 1 && blocks.every((block) => block.eq(schema.nodes.textblock.create({ ...block.attrs, kind: "bullet" }, schema.text(text))));
  });

test("[PROSE-16] text has a sign before it exactly when it would be read as something else without", () => {
  fc.assert(
    fc.property(fc.array(fc.constantFrom(...SIGNED), { minLength: 1, maxLength: 5 }), (words) => {
      const text = words.join(" ");

      expect([text, printed({}, [schema.text(text)]) === text]).toStrictEqual([text, isReadAs(text)]);
    }),
    { numRuns: 3000, seed: 1 },
  );
});
