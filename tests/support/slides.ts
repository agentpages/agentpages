import { createDeckDocument, createSlideDocument, type DeckDocument, type ElementContent, type HtmlSlide, type NewThing, type SlideElement, type Style, type Theme, type ThingOp } from "@agentpages/deck";
import { DECK, MAIN, type Op, SLIDES, toBase64 } from "@agentpages/protocol";
import { WORDS } from "@agentpages/slides";
import * as Y from "yjs";
import { accepted, idsIn, NO_THEME } from "./deck-html.ts";
import { seeded } from "./random.ts";

const SLIDE_DOCUMENT = createSlideDocument({ maxElements: 1000 });

const DECK_DOCUMENT = createDeckDocument({ maxSlides: 101, maxStyles: 200 });

type Contents = ReadonlyMap<string, ElementContent>;

/** What some edits change in a document, as an update. */
const editOf = (document: DeckDocument, { yjs, ops }: { yjs: Y.Doc; ops: readonly ThingOp[] }): string => {
  const known = Y.encodeStateVector(yjs);
  const verdict = document.edit(yjs, { ops, random: seeded(ops.length) });
  if (!verdict.ok) throw new Error(JSON.stringify(verdict));
  return toBase64(Y.encodeStateAsUpdate(yjs, known));
};

const merge = (collection: string, { id, update }: { id: string; update: string }): Op => ({ op: "merge", collection, id, update });

/** An op that edits a slide, of which `yjs` is a copy. */
export const slideEdit = (id: string, { yjs = new Y.Doc(), ops }: { yjs?: Y.Doc; ops: readonly ThingOp[] }): Op => merge(SLIDES, { id, update: editOf(SLIDE_DOCUMENT, { yjs, ops }) });

/** An op that edits what the slides share, of which `yjs` is a copy. */
export const deckEdit = ({ yjs = new Y.Doc(), ops }: { yjs?: Y.Doc; ops: readonly ThingOp[] }): Op => merge(DECK, { id: MAIN, update: editOf(DECK_DOCUMENT, { yjs, ops }) });

const classesOf = (classes: readonly string[]): Record<string, true> => Object.fromEntries(classes.map((id) => [`class/${id}`, true]));

const thingOf = ({ id, kind, classes, style, attributes, children }: SlideElement): NewThing => ({ id, kind, set: { ...classesOf(classes), ...style, ...attributes }, holds: children.map(thingOf) });

const slideOps = ({ classes, style, attributes, elements }: HtmlSlide["slide"]): ThingOp[] => [
  { op: "set", root: "slide", set: { ...classesOf(classes), ...style, ...attributes } },
  { op: "insert", root: "elements", things: elements.map(thingOf), at: { side: "end" } },
];

/** What the elements of a slide hold, as its document in `WORDS`. */
export const wordsOf = (id: string, { contents, notes = [] }: { contents: Contents; notes?: HtmlSlide["notes"] }): Op => ({
  op: "put",
  collection: WORDS,
  id,
  data: { contents: Object.fromEntries(contents), notes },
});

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
  const held = (slide: HtmlSlide["slide"]): Contents => {
    const ids = new Set(idsIn(slide.elements));
    return new Map([...contents].filter(([id]) => ids.has(id)));
  };
  return [
    deckEdit({ ops: [{ op: "set", root: "deck", set }, ...themeOps({ ...NO_THEME, ...added }), { op: "insert", root: "outline", things, at: { side: "end" } }] }),
    ...written.flatMap(({ id, slide, notes }) => [slideEdit(id, { ops: slideOps(slide) }), wordsOf(id, { contents: held(slide), notes })]),
  ];
};
