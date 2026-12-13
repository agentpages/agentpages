import { readWords, type SlideElement, type StoredWords, wordsModel, wordsOn, type WordsForm } from "@agentpages/deck";
import { expect, test } from "vitest";
import type * as Y from "yjs";
import { asking, changeIn, docFrom, doneBy, type Kept, kept, markerOf, refusalOf, save, typedIn, worked } from "./support/prose-live.ts";

/** Makes a document say something, as `deck_edit` does. */
const says = (document: Kept, form: WordsForm): void => {
  save(document, worked(wordsModel.edit(document, asking(form))).change);
};

const saying = (form: WordsForm): Kept => {
  const document = kept();
  says(document, form);
  return document;
};

const merges = (document: Kept, update: Uint8Array): void => {
  save(document, worked(wordsModel.merge(document, update)));
};

type Tag = NonNullable<SlideElement["attributes"]["tag"]>;

/** What an element with a tag and the slide with the same id read of a document. */
const readOf = (document: Kept, tag: Tag): ReturnType<typeof wordsOn> => {
  const elements: SlideElement[] = [{ id: "a", kind: "text", classes: [], style: {}, attributes: { tag }, children: [] }];
  return wordsOn({ words: new Map([["a", readWords(docFrom(wordsModel.state(document)))]]), data: new Map() }, { id: "a", elements });
};

const contentOf = (document: Kept, tag: Tag = "p"): StoredWords | undefined => readOf(document, tag).contents.get("a");

const LOOK = { color: "#ff0000", "font-size": "40px" } as const;

const CELL = { header: false, classes: [], style: {} };

const FORMS: [tag: Tag, form: WordsForm][] = [
  ["p", { words: [] }],
  ["h1", { words: [{ text: "a\nb " }, { text: "c", bold: true, italic: true, underline: true, strike: true, code: true, script: "sub", href: "https://a.test/", look: LOOK }, { text: "2", script: "super" }] }],
  ["ul", { items: [] }],
  ["ol", { items: [{ depth: 0, ordered: true, words: [{ text: "one" }], look: LOOK }, { depth: 8, ordered: false, words: [] }] }],
  ["table", { rows: [] }],
  [
    "table",
    {
      rows: [
        [{ ...CELL, header: true, colspan: 2, classes: ["b", "c"], style: LOOK, words: [{ text: "head" }] }],
        [{ ...CELL, rowspan: 2, words: [] }, { ...CELL, words: [{ text: "x" }] }],
        [{ ...CELL, words: [{ text: "y" }] }],
      ],
    },
  ],
];

test.for(FORMS)("[DECK-102] [DECK-103] [DECK-104] a %s reads as it was written: %j", ([tag, form]) => {
  expect(contentOf(saying(form), tag)).toStrictEqual(form);
});

test("[DECK-104] the notes of a slide are a paragraph each", () => {
  const notes = [[{ text: "one" }], [], [{ text: "two", bold: true as const }]];

  expect(readOf(saying({ notes }), "p").notes).toStrictEqual(notes);
});

test("[DECK-104] the blocks of a text that is no list are one text with breaks, and those of a list are items", () => {
  const document = saying({ notes: [[{ text: "a" }], [], [{ text: "b", bold: true }]] });

  expect(contentOf(document, "h1")).toStrictEqual({ words: [{ text: "a\n" }, { text: "\n" }, { text: "b", bold: true }] });
  expect(contentOf(document, "ul")).toStrictEqual({ items: [[{ text: "a" }], [], [{ text: "b", bold: true }]].map((words) => ({ depth: 0, ordered: false, words })) });
});

test("[DECK-104] words of a table that are in no row are a row each, and a row that lacks a cell gets one", () => {
  expect(contentOf(saying({ words: [{ text: "a" }] }), "table")).toStrictEqual({ rows: [[{ ...CELL, words: [{ text: "a" }] }]] });
  expect(contentOf(saying({ rows: [[{ ...CELL, words: [] }, { ...CELL, words: [] }], [{ ...CELL, words: [] }]] }), "table")).toMatchObject({ rows: [[{}, {}], [{}, {}]] });
});

const marking = (marks: Record<string, object>) => (text: Y.Text): void => {
  text.format(0, 1, marks);
};

const adding = (entries: Record<string, unknown>) => (text: Y.Text): void => {
  text.insertEmbed(text.length, markerOf(entries));
};

const looking = (look: string): ReturnType<typeof adding> => adding({ type: "textblock", id: "b1", look });

const STRAYS: [what: string, change: (text: Y.Text, yjs: Y.Doc) => void][] = [
  ["mark highlight", marking({ highlight: { color: "red" } })],
  ["mark color", marking({ color: { color: "red" } })],
  ["look position:fixed", marking({ look: { css: "position:fixed" } })],
  ["footnote", (text) => { text.insertEmbed(0, { kind: "footnote", note: "n1" }); }],
  ["divider", adding({ type: "divider", id: "b1" })],
  ["textblock whose kind is heading", adding({ type: "textblock", id: "b1", kind: "heading" })],
  ["textblock whose depth is 9", adding({ type: "textblock", id: "b1", depth: 9 })],
  ["textblock whose align is center", adding({ type: "textblock", id: "b1", align: "center" })],
  ["textblock whose look is background:url(https://a.test/)", looking("background:url(https://a.test/)")],
  ["textblock whose look is top:1px;color:#ff0000", looking("top:1px;color:#ff0000")],
  ["textblock whose look is color: #ff0000", looking("color: #ff0000")],
  ["textblock whose look is ", looking("")],
  ["table whose depth is 1", adding({ type: "table", id: "b1", depth: 1, header: false })],
  ["table whose header is true", adding({ type: "table", id: "b1", header: true })],
  ["cell whose align is right", adding({ type: "cell", column: "c1", align: "right" })],
  ["cell whose look is color:red", adding({ type: "cell", column: "c1", look: "color:red" })],
  ["doc whose font is serif", (_text, yjs) => { yjs.getMap("look").set("font", "serif"); }],
];

test.for(STRAYS)("[DECK-102] [DECK-103] a merge that brings a %s is refused", ([what, change]) => {
  const document = saying({ words: [{ text: "One" }] });

  expect(refusalOf(wordsModel.merge(document, doneBy(document, change)))).toStrictEqual({ error: "InvalidParams", message: `The update is not one of a document: A document has no ${what}.` });
  expect(contentOf(document)).toStrictEqual({ words: [{ text: "One" }] });
});

test("[DECK-102] what is none of the forms is refused", () => {
  expect([{ csv: "a" }, {}, null, "words"].map((edit) => refusalOf(wordsModel.edit(kept(), asking(edit))))).toStrictEqual(
    Array.from({ length: 4 }, () => ({ error: "InvalidParams", message: "This is nothing that an element can say in words." })),
  );
});

test("[DECK-105] what a person types while an agent rewords the same text stays, in a text, an item and a cell", () => {
  const before = { ...CELL, words: [{ text: "two weeks" }] };
  const documents: [Kept, WordsForm, Tag, number][] = [
    [saying({ words: [{ text: "two weeks" }] }), { words: [{ text: "three weeks" }] }, "p", 9],
    [saying({ items: [{ depth: 0, ordered: false, words: [{ text: "two weeks" }] }] }), { items: [{ depth: 0, ordered: true, words: [{ text: "three weeks" }], look: LOOK }, { depth: 0, ordered: true, words: [{ text: "new" }] }] }, "ul", 9],
    [saying({ rows: [[before, before]] }), { rows: [[{ ...before, style: LOOK, classes: ["b"], words: [{ text: "three weeks" }] }, before]] }, "table", 12],
  ];
  const left = documents.map(([document, form, tag, end]) => {
    const typed = typedIn(document, [0, (letters) => { letters.insert(end, " or so"); }]);
    says(document, form);
    merges(document, typed);
    return contentOf(document, tag);
  });

  expect(left).toStrictEqual([
    { words: [{ text: "three weeks or so" }] },
    { items: [{ depth: 0, ordered: true, words: [{ text: "three weeks or so" }], look: LOOK }, { depth: 0, ordered: true, words: [{ text: "new" }] }] },
    { rows: [[{ ...before, style: LOOK, classes: ["b"], words: [{ text: "three weeks or so" }] }, before]] },
  ]);
});

test("[DECK-105] who writes what a text says already changes nothing, and a merged cell that is split stays split", () => {
  const rows = [[{ ...CELL, colspan: 2, words: [{ text: "a" }] }], [{ ...CELL, words: [] }, { ...CELL, words: [] }]];
  const split = [[{ ...CELL, words: [{ text: "a" }] }, { ...CELL, words: [] }], [{ ...CELL, words: [] }, { ...CELL, words: [] }]];
  const document = saying({ rows });

  expect(worked(wordsModel.edit(document, asking({ rows }))).change).toBeNull();
  expect(changeIn(worked(wordsModel.edit(document, asking({ rows: split })))).notices).toStrictEqual([]);
  says(document, { rows: split });
  expect(contentOf(document, "table")).toStrictEqual({ rows: split });
});
