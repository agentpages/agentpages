import { createDeckDocument, createSlideDocument, type HtmlSlide, type NewThing, propertiesOf, type StoredWords, type Style, type Theme, thingOf, type ThingOp, WORDS } from "@agentpages/deck";
import { DECK, MAIN, type Op, SLIDES } from "@agentpages/protocol";
import * as Y from "yjs";
import { accepted, NO_THEME } from "./deck-html.ts";
import { type CopyEdit, editOf, merge } from "./live-ops.ts";

const SLIDE_DOCUMENT = createSlideDocument({ maxElements: 1000 });

const DECK_DOCUMENT = createDeckDocument({ maxSlides: 100, maxStyles: 200 });

/** An op that edits a slide, of which `yjs` is a copy. */
export const slideEdit = (id: string, { yjs = new Y.Doc(), ops }: Pick<CopyEdit, "ops"> & Partial<CopyEdit>): Op => merge(SLIDES, { id, update: editOf(SLIDE_DOCUMENT, { yjs, ops }) });

/** An op that edits what the slides share, of which `yjs` is a copy. */
export const deckEdit = ({ yjs = new Y.Doc(), ops }: Pick<CopyEdit, "ops"> & Partial<CopyEdit>): Op => merge(DECK, { id: MAIN, update: editOf(DECK_DOCUMENT, { yjs, ops }) });

const slideOps = (slide: HtmlSlide["slide"]): ThingOp[] => [
  { op: "set", root: "slide", set: propertiesOf(slide) },
  { op: "insert", root: "elements", things: slide.elements.map(thingOf), at: { side: "end" } },
];

/** An op that writes what an element holds, or the notes of a slide. */
export const wordsOf = (id: string, words: StoredWords): Op => ({ op: "put", collection: WORDS, id, data: { ...words } });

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

/** The ops that write a deck from HTML, all in one commit. */
export const deckOps = (html: string, { set = {}, outline }: DeckSaid = {}): Op[] => {
  const { slides, contents, added } = accepted(html);
  const written = slides.map(({ slide, notes }, at) => ({ slide, notes, id: `s${String(at + 1)}` }));
  const things = outline ?? written.map(({ id }) => ({ id, kind: "slide" }));
  return [
    deckEdit({ ops: [{ op: "set", root: "deck", set }, ...themeOps({ ...NO_THEME, ...added }), { op: "insert", root: "outline", things, at: { side: "end" } }] }),
    ...written.flatMap(({ id, slide, notes }) => [slideEdit(id, { ops: slideOps(slide) }), wordsOf(id, { notes })]),
    ...[...contents].map(([id, content]) => wordsOf(id, content)),
  ];
};
