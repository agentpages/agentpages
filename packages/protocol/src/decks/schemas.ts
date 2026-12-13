import * as v from "valibot";
import { QUOTE_PATTERN } from "../common/patterns.js";
import { closed, CountSchema, described, JsonObjectSchema, mapOf, NameSchema, oneOf, type Raw, UuidSchema } from "../common/schemas.js";
import { exchange } from "../common/seal.js";
import type { ExchangeSchemas } from "../common/validate.js";
import { listedOps } from "../documents/listed-ops.js";
import { unlessLater } from "./later.js";
import type { DeckTools } from "./tools.js";
import type { DeckContent, DeckFill, DeckInserted, DeckOp, DeckPlace, DeckSettable, DeckSide, DeckThings, DeckView, DeckWhere, DeckWritten } from "./types.js";

const IdsSchema: Raw<string[]> = v.array(v.string());

const slide = closed({ slide: described(v.string(), "The id of a slide, such as `s2k9q`.") });

const element = closed({ element: described(v.string(), "The id of an element, such as `k3f9a`.") });

const deck = closed({ deck: described(v.literal(true), "The deck itself.") });

const several = [closed({ slides: described(IdsSchema, "Ids of slides.") }), closed({ elements: described(IdsSchema, "Ids of elements.") })] as const;

const section = closed({ section: described(v.string(), "The id of a section.") });

const BY_WORDS = "read the element with deck_read, and replace it whole with html";

/** The targets of a later version. */
const TARGETS = new Map([
  ["find", BY_WORDS],
  ["cell", BY_WORDS],
  ["notes", "set them with the attrs of the slide, { \"notes\": \"<p>…</p>\" }"],
]);

/** One of some targets. `expects` names them all. */
const targetOf = <T>(schema: Raw<T>, expects: string): Raw<T> => unlessLater(schema, { expects, namesIn: Object.keys, instead: TARGETS });

const target = <Options extends v.UnionOptions>(expects: string, options: Options): Raw<v.InferOutput<v.UnionSchema<Options, undefined>>> => targetOf(oneOf(expects, options), expects);

const ONE = "{ slide } or { element }";

const THINGS = "{ slide }, { slides }, { section }, { element } or { elements }";

const PlaceSchema: Raw<DeckPlace> = oneOf("{ deck: true }, { section }, { slide } or { element }", [deck, section, slide, element]);

const WrittenSchema: Raw<DeckWritten> = target(ONE, [slide, element]);

const ThingsSchema: Raw<DeckThings> = target(THINGS, [slide, section, element, ...several]);

const WhereSchema: Raw<DeckWhere> = closed({
  where: described(
    closed({
      kind: v.exactOptional(described(v.string(), "Such as `text` or `picture`.")),
      class: v.exactOptional(described(v.string(), "The name of a style of the theme.")),
      slide: v.exactOptional(v.string()),
      section: v.exactOptional(v.string()),
    }),
    "Every element of the deck that has all of these.",
  ),
});

const SettableOptions = [slide, section, element, ...several, WhereSchema, deck, closed({ theme: described(v.literal(true), "What the slides share.") })] as const;

const SettableSchema: Raw<DeckSettable> = target(`${THINGS.replace(" or", ",")}, { where }, { deck: true } or { theme: true }`, SettableOptions);

const HTML =
  "Slides, each a `<section>`, or elements. Ordinary HTML and CSS with a `<style>`, classes and shorthands, on a canvas of 1920 by 1080 px. Pictures are `<img src=\"file:ID\" alt>`, charts `<chart>`, notes an `<aside>` in the section.";

const IN_HTML = "send html";

const contentOf = <T>(schema: Raw<T>, expects: string): Raw<T> => unlessLater(schema, { expects, namesIn: Object.keys, instead: new Map([["text", IN_HTML], ["markdown", IN_HTML]]) });

const html = closed({ html: described(v.string(), HTML) });

const ContentSchema: Raw<DeckContent> = contentOf(oneOf("{ html }", [html]), "{ html }");

const FILLS =
  "Slides from layouts, which the outline names with their elements: `{ \"layout\": \"quote\", \"words\": { \"quote\": \"It just works.\", \"by\": \"Mo Li\" } }`.";

const INTO =
  "HTML by the name of an element: words, `<b>`, a `<ul>`, or one `<img src=\"file:ID\" alt>`, `<chart>` or `<svg>` in its place. What gets none is left out.";

const FillSchema: Raw<DeckFill> = closed({
  layout: v.string(),
  words: v.exactOptional(described(mapOf({ key: v.string(), value: v.string() }), INTO)),
  notes: v.exactOptional(v.string()),
  id: v.exactOptional(v.string()),
});

const SectionSchema = closed({ title: NameSchema, slides: v.exactOptional(described(IdsSchema, "Slides of the deck that go in it.")), id: v.exactOptional(v.string()) });

const INSERTED = "{ html }, { slides } or { section }";

const InsertedSchema: Raw<DeckInserted> = contentOf(
  oneOf(INSERTED, [html, closed({ slides: described(v.pipe(v.array(FillSchema), v.minLength(1)), FILLS) }), closed({ section: described(SectionSchema, "A section of the outline.") })]),
  INSERTED,
);

const SideSchema: Raw<DeckSide> = described(v.picklist(["before", "after", "start", "end"]), "Beside it, or first or last in it.");

const guard = {
  ifHash: v.exactOptional(described(v.union([v.string(), IdsSchema]), "The 8 digits after the id of each, as you read them. Refused when they do not match what is there now.")),
  force: v.exactOptional(described(v.boolean(), "In place of `ifHash`: whatever is there now may go.")),
};

const STYLE = "CSS properties one by one, no shorthands: `{ \"left\": \"128px\" }`. `null` removes one.";

const ATTRS =
  "Of elements: `class`, `alt`, `step` and the like. Of slides: `skipped`, `transition`, `notes`. Of a section: `title`. Of the deck: `title`, `size`, `cover`. Of the theme: `{ \"colors\": { \"accent\": \"#1a7fc2\" }, \"fonts\": {}, \"kinds\": { \"h1\": { \"font-size\": \"96px\" } }, \"styles\": { \"caption\": {} }, \"layouts\": { \"agenda\": \"<section>…</section>\" } }`.";

const FORMS = [
  closed({ op: v.literal("replace"), target: WrittenSchema, content: ContentSchema, ...guard }),
  closed({ op: v.literal("insert"), at: PlaceSchema, side: SideSchema, content: InsertedSchema }),
  closed({ op: v.literal("delete"), target: ThingsSchema, ...guard }),
  closed({ op: v.literal("move"), target: ThingsSchema, to: PlaceSchema, side: SideSchema }),
  closed({ op: v.literal("copy"), target: ThingsSchema, to: PlaceSchema, side: SideSchema }),
  closed({
    op: v.literal("set"),
    target: SettableSchema,
    style: v.exactOptional(described(mapOf({ key: v.string(), value: v.nullable(v.string()) }), STYLE)),
    attrs: v.exactOptional(described(JsonObjectSchema, ATTRS)),
  }),
] as const;

const OpSchema: Raw<DeckOp> = unlessLater(v.variant("op", FORMS), {
  expects: "one of the ops insert, replace, delete, move, copy, set",
  namesIn: ({ op }) => [op],
  instead: new Map([
    ["format", "replace the whole text with html that has <b>, <i> or a <span style>"],
    ["restore", "list the revisions with state_history, and restore one with state_commit"],
  ]),
});

const kind = <K extends DeckView["kind"]>(name: K, description: string): Raw<K> => described(v.literal(name), description);

const ViewsSchema = v.variant("kind", [
  closed({ kind: kind("outline", "Every slide in one line.") }),
  closed({ kind: kind("slide", "One slide as HTML, with the hash of it and of its elements."), id: v.string() }),
  closed({ kind: kind("element", "One element as HTML, with the hash of it and of what it holds."), id: v.string() }),
  closed({ kind: kind("search", "Where some words are."), text: v.pipe(v.string(), v.regex(QUOTE_PATTERN)) }),
  closed({ kind: kind("since", "What is new, changed or gone after the commit `seq`."), seq: CountSchema }),
  closed({ kind: kind("theme", "The colours, the fonts and the styles that the slides share, as a `<style>`, and the layouts.") }),
]);

const LATER_VIEWS = new Map([
  ["layout", "look at the page with pages_render"],
  ["at", "list the revisions with state_history, and get one with state_get"],
]);

const ViewSchema: Raw<DeckView> = unlessLater(ViewsSchema, { expects: "one of the kinds outline, slide, element, search, since, theme", namesIn: (view) => [view.kind], instead: LATER_VIEWS });

/** The params of the tools of decks as a list of tools shows them. */
export const DECK_TOOL_PARAMS: { readonly [T in keyof DeckTools]: Raw<unknown> } = {
  deck_edit: v.object({ opId: UuidSchema, pageId: UuidSchema, ops: listedOps(FORMS) }),
  deck_read: v.object({ pageId: UuidSchema, view: ViewsSchema }),
};

export const DECK_TOOL_SCHEMAS: ExchangeSchemas<DeckTools> = {
  deck_edit: exchange(
    v.object({ opId: UuidSchema, pageId: UuidSchema, ops: v.pipe(v.array(OpSchema), v.minLength(1)) }),
    v.object({ seq: CountSchema, text: v.string(), notices: v.array(v.string()), layout: v.exactOptional(v.string()) }),
  ),
  deck_read: exchange(v.object({ pageId: UuidSchema, view: ViewSchema }), v.object({ seq: CountSchema, text: v.string() })),
};
