import { createDeckDocument, createSlideDocument, type HtmlResult, type HtmlSlide, type NewThing, propertiesOf, type StoredWords, type WordsForm, type Style, type Theme, thingOf, type ThingOp, isData, writeWords } from "@agentpages/deck";
import { DATA, DECK, MAIN, type Op, SLIDES, toBase64, WORDS } from "@agentpages/protocol";
import * as Y from "yjs";
import { accepted, counter, NO_THEME } from "./deck-html.ts";
import { seeded } from "./random.ts";
import { type CopyEdit, editOf, merge } from "./live-ops.ts";

const SLIDE_DOCUMENT = createSlideDocument({ maxElements: 1000 });

const DECK_DOCUMENT = createDeckDocument({ maxSlides: 500, maxStyles: 200 });

/** An op that edits a slide, of which `yjs` is a copy. */
export const slideEdit = (id: string, { yjs = new Y.Doc(), ops }: Pick<CopyEdit, "ops"> & Partial<CopyEdit>): Op => merge(SLIDES, { id, update: editOf(SLIDE_DOCUMENT, { yjs, ops }) });

/** An op that edits what the slides share, of which `yjs` is a copy. */
export const deckEdit = ({ yjs = new Y.Doc(), ops }: Pick<CopyEdit, "ops"> & Partial<CopyEdit>): Op => merge(DECK, { id: MAIN, update: editOf(DECK_DOCUMENT, { yjs, ops }) });

const slideOps = (slide: HtmlSlide["slide"]): ThingOp[] => [
  { op: "set", root: "slide", set: propertiesOf(slide) },
  { op: "insert", root: "elements", things: slide.elements.map(thingOf), at: { side: "end" } },
];

/** A Yjs client for who writes something first, the same each time. */
const clientFor = (form: WordsForm): number => Buffer.from(JSON.stringify(form)).reduce((sum, byte) => (sum * 31 + byte) % 1_000_003, 7);

/** A copy of a document of words as `wordsOf` first wrote it, which is the same each time. */
const firstWords = (form: WordsForm): Y.Doc => {
  const yjs = new Y.Doc();
  yjs.clientID = clientFor(form);
  writeWords(yjs, { form, random: seeded(1) });
  return yjs;
};

/** An op that first writes what an element holds, or the notes of a slide. */
export const wordsOf = (id: string, words: StoredWords): Op =>
  isData(words) ? { op: "put", collection: DATA, id, data: { ...words } } : merge(WORDS, { id, update: toBase64(Y.encodeStateAsUpdate(firstWords(words))) });

/** A copy of the words of an element that `wordsOf` wrote some text in. */
export const copySaying = (text: string): Y.Doc => firstWords({ words: [{ text }] });

/** An op that makes an element say something else, of whose words `yjs` is a copy. */
export const rewordedOf = (id: string, { yjs, now }: { yjs: Y.Doc; now: WordsForm }): Op => {
  const known = Y.encodeStateVector(yjs);
  yjs.clientID = 1_000_003 + clientFor(now);
  writeWords(yjs, { form: now, random: seeded(2) });
  return merge(WORDS, { id, update: toBase64(Y.encodeStateAsUpdate(yjs, known)) });
};

const named = (kind: string, look: Style): [string, string][] => Object.entries<string>(look).map(([name, value]) => [`${kind}/${name}`, value]);

const tokensOf = (key: "color" | "font", values: Record<string, string>): Record<string, object> => Object.fromEntries(Object.entries(values).map(([name, value]) => [name, { [key]: value }]));

const themeOps = ({ colors, fonts, kinds, styles }: Theme): ThingOp[] => [
  { op: "set", root: "tokens", set: { ...tokensOf("color", colors), ...tokensOf("font", fonts) } },
  { op: "set", root: "kinds", set: Object.fromEntries(Object.entries<Style>(kinds).flatMap(([kind, look]) => named(kind, look))) },
  { op: "insert", root: "styles", things: styles.map(({ id, name, style }) => ({ id, kind: "style", set: { name, ...style } })), at: { side: "end" } },
];

/** What a test says of a deck beside its HTML. */
export interface DeckSaid {
  /** What the document of the deck has, such as its `size`. */
  set?: Record<string, unknown>;
  /** The slides and sections, where they are not just the slides in order. They are `s1`, `s2` and so on. */
  outline?: NewThing[];
}

/** What the HTML of a deck says, which may come in parts: one has no more than 2,000 elements. The first says the styles. */
const readParts = (html: string | readonly string[]): Pick<HtmlResult, "slides" | "contents" | "added"> => {
  const newId = counter();
  const parts = [html].flat().map((part) => accepted(part, { newId }));
  return { slides: parts.flatMap(({ slides }) => slides), contents: new Map(parts.flatMap(({ contents }) => [...contents])), added: parts[0]?.added ?? NO_THEME };
};

/** The ops that write a deck from HTML, all in one commit. */
export const deckOps = (html: string | readonly string[], { set = {}, outline }: DeckSaid = {}): Op[] => {
  const { slides, contents, added } = readParts(html);
  const written = slides.map(({ slide, notes }, at) => ({ slide, notes, id: `s${String(at + 1)}` }));
  const things = outline ?? written.map(({ id }) => ({ id, kind: "slide" }));
  return [
    deckEdit({ ops: [{ op: "set", root: "deck", set }, ...themeOps({ ...NO_THEME, ...added }), { op: "insert", root: "outline", things, at: { side: "end" } }] }),
    ...written.flatMap(({ id, slide, notes }) => [slideEdit(id, { ops: slideOps(slide) }), wordsOf(id, { notes })]),
    ...[...contents].map(([id, content]) => wordsOf(id, content)),
  ];
};
