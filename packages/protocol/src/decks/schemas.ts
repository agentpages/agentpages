import * as v from "valibot";
import { QUOTE_PATTERN } from "../common/patterns.js";
import { closed, CountSchema, described, JsonObjectSchema, mapOf, NameSchema, oneOf, type Raw, UuidSchema } from "../common/schemas.js";
import { exchange } from "../common/seal.js";
import type { ExchangeSchemas } from "../common/validate.js";
import { listedOps } from "../documents/listed-ops.js";
import { unlessLater } from "./later.js";
import type { DeckTools } from "./tools.js";
import type { DeckCells, DeckContent, DeckFill, DeckInserted, DeckOp, DeckPlace, DeckQuote, DeckSettable, DeckSide, DeckThings, DeckView, DeckWhere, DeckWorded, DeckWritten } from "./types.js";

const IdsSchema: Raw<string[]> = v.array(v.string());

const slide = closed({ slide: described(v.string(), "The id of a slide, such as `s2k9q`.") });

const element = closed({ element: v.string() });

const deck = closed({ deck: described(v.literal(true), "The deck itself.") });

const several = [closed({ slides: described(IdsSchema, "Ids of slides.") }), closed({ elements: described(IdsSchema, "Ids of elements.") })] as const;

const section = closed({ section: described(v.string(), "The id of a section.") });

const quote = closed({
  find: described(v.pipe(v.string(), v.regex(QUOTE_PATTERN)), "Words of one text, item, cell or of the notes, quoted as they are, without tags."),
  nth: v.exactOptional(described(CountSchema, "Which of them, from 1, when the words are there more than once.")),
  within: v.exactOptional(described(v.string(), "The id of the slide or the element to look in.")),
});

const cells = closed({
  element: described(v.string(), "The id of an element, such as `k3f9a`."),
  row: v.exactOptional(described(CountSchema, "With `row`, `col` or both, the cells of a table, from 1.")),
  col: v.exactOptional(CountSchema),
});

/** The targets of a later version. */
const TARGETS = new Map([
  ["notes", "set them with the attrs of the slide, { \"notes\": \"<p>…</p>\" }, or quote words of them with find"],
]);

/** One of some targets. `expects` names them all. */
const targetOf = <T>(schema: Raw<T>, expects: string): Raw<T> => unlessLater(schema, { expects, namesIn: Object.keys, instead: TARGETS });

const target = <Options extends v.UnionOptions>(expects: string, options: Options): Raw<v.InferOutput<v.UnionSchema<Options, undefined>>> => targetOf(oneOf(expects, options), expects);

const THINGS = "{ slide }, { slides }, { section }, { element } or { elements }";

const CELLS = "{ element, row?, col? }";

const QUOTE = "{ find, nth?, within? }";

/** The same things as in a target, where the list of tools says what each is. */
const places = [closed({ deck: v.literal(true) }), closed({ section: v.string() }), closed({ slide: v.string() })] as const;

const bare = closed({ element: v.string() });

const lines = closed({ element: v.string(), row: v.exactOptional(CountSchema), col: v.exactOptional(CountSchema) });

const beside = closed({ find: v.pipe(v.string(), v.regex(QUOTE_PATTERN)), nth: v.exactOptional(CountSchema), within: v.exactOptional(v.string()) });

const PLACES = "{ deck: true }, { section }, { slide }";

const PlaceSchema: Raw<DeckPlace> = oneOf(`${PLACES} or { element }`, [...places, bare]);

const SpotSchema: Raw<DeckPlace | DeckCells | DeckQuote> = oneOf(`${PLACES}, ${CELLS} or ${QUOTE}`, [...places, lines, beside]);

const WrittenSchema: Raw<DeckWritten> = target(`{ slide }, ${CELLS} or ${QUOTE}`, [slide, cells, quote]);

const WordedSchema: Raw<DeckWorded> = target(`${QUOTE}, ${CELLS} or { elements }`, [quote, cells, several[1]]);

const RemovedSchema: Raw<DeckThings | DeckCells | DeckQuote> = target(`{ slide }, { slides }, { section }, ${CELLS}, { elements } or ${QUOTE}`, [slide, section, cells, ...several, quote]);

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

const SettableOptions = [slide, section, cells, quote, ...several, WhereSchema, deck, closed({ theme: described(v.literal(true), "What the slides share.") })] as const;

const SettableSchema: Raw<DeckSettable> = target(`{ slide }, { slides }, { section }, ${CELLS}, { elements }, ${QUOTE}, { where }, { deck: true } or { theme: true }`, SettableOptions);

const HTML =
  "Slides, each a `<section>`, or elements. Ordinary HTML and CSS with a `<style>`, classes and shorthands, on a canvas of 1920 by 1080 px. Pictures are `<img src=\"file:ID\" alt>`, charts `<chart>`, notes an `<aside>` in the section. Beside an item that is quoted, `<li>` adds items. Beside a row, `<tr>` adds rows. Beside a column, a `<tr>` for every row has its new cells.";

const contentOf = <T>(schema: Raw<T>, expects: string): Raw<T> => unlessLater(schema, { expects, namesIn: Object.keys, instead: new Map([["markdown", "send html"]]) });

const html = closed({ html: described(v.string(), HTML) });

const text = closed({ text: described(v.string(), "Words as they are. In a replace they keep the style of those they reword.") });

const ContentSchema: Raw<DeckContent> = contentOf(oneOf("{ html } or { text }", [html, text]), "{ html } or { text }");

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

const INSERTED = "{ html }, { text }, { slides } or { section }";

const InsertedSchema: Raw<DeckInserted> = contentOf(
  oneOf(INSERTED, [html, text, closed({ slides: described(v.pipe(v.array(FillSchema), v.minLength(1)), FILLS) }), closed({ section: described(SectionSchema, "A section of the outline.") })]),
  INSERTED,
);

const SideSchema: Raw<DeckSide> = described(v.picklist(["before", "after", "start", "end"]), "Beside it, or first or last in it.");

const guard = {
  ifHash: v.exactOptional(described(v.union([v.string(), IdsSchema]), "Of `replace` and `delete`: the 8 digits after the id of each, for a cell that of its table. Refused when they do not match what is there now.")),
  force: v.exactOptional(described(v.boolean(), "In place of `ifHash`: whatever is there now may go.")),
};

const STYLE = "CSS properties one by one, no shorthands: `{ \"left\": \"128px\" }`. `null` removes one.";

const ATTRS =
  "Of elements: `class`, `alt`, `step` and the like. Of slides: `skipped`, `transition`, `notes`. Of a section: `title`. Of the deck: `title`, `size`, `cover`. Of the theme: `{ \"colors\": { \"accent\": \"#1a7fc2\" }, \"fonts\": {}, \"kinds\": { \"h1\": { \"font-size\": \"96px\" } }, \"styles\": { \"caption\": {} }, \"layouts\": { \"agenda\": \"<section>…</section>\" } }`.";

const ShadeSchema = v.union([v.string(), v.literal(false)]);

const marks = {
  bold: v.exactOptional(described(v.boolean(), "`false` takes a style away.")),
  italic: v.exactOptional(v.boolean()),
  underline: v.exactOptional(v.boolean()),
  strike: v.exactOptional(v.boolean()),
  code: v.exactOptional(v.boolean()),
  highlight: v.exactOptional(described(ShadeSchema, "A colour, such as `#fff3b0` or `var(--accent)`.")),
  color: v.exactOptional(ShadeSchema),
  link: v.exactOptional(described(ShadeSchema, "An address.")),
};

const FORMS = [
  closed({ op: v.literal("format"), target: WordedSchema, ...marks }),
  closed({ op: v.literal("replace"), target: WrittenSchema, content: ContentSchema, ...guard }),
  closed({ op: v.literal("insert"), at: SpotSchema, side: SideSchema, content: InsertedSchema }),
  closed({ op: v.literal("delete"), target: RemovedSchema, ...guard }),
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
  expects: "one of the ops insert, replace, delete, move, copy, set, format",
  namesIn: ({ op }) => [op],
  instead: new Map([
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
    v.object({ seq: CountSchema, text: v.string(), notices: v.array(v.string()) }),
  ),
  deck_read: exchange(v.object({ pageId: UuidSchema, view: ViewSchema }), v.object({ seq: CountSchema, text: v.string() })),
};
