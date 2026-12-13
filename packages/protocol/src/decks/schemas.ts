import * as v from "valibot";
import { OpIdSchema, PageIdSchema } from "../common/inputs.js";
import { QUOTE_PATTERN } from "../common/patterns.js";
import { closed, CountSchema, described, JsonObjectSchema, mapOf, oneOf, type Raw, told } from "../common/schemas.js";
import { listedOps } from "../documents/listed-ops.js";
import { unlessLater } from "./later.js";
import type { DeckEditParams, DeckReadParams, DeckTools } from "./tools.js";
import type { DeckContent, DeckOp, DeckPlace, DeckSettable, DeckSide, DeckThings, DeckView, DeckWhere, DeckWritten } from "./types.js";

const IdsSchema: Raw<string[]> = v.array(v.string());

const slide = closed({ slide: described(v.string(), "The id of a slide, such as `s2k9q`.") });

const element = closed({ element: described(v.string(), "The id of an element, such as `k3f9a`.") });

const deck = closed({ deck: described(v.literal(true), "The deck itself.") });

const several = [closed({ slides: described(IdsSchema, "Ids of slides.") }), closed({ elements: described(IdsSchema, "Ids of elements.") })] as const;

const BY_WORDS = "read the element with deck_read, and replace it whole with html";

/** The targets of a later version. */
const TARGETS = new Map([
  ["find", BY_WORDS],
  ["cell", BY_WORDS],
  ["notes", "read the slide with deck_read, and replace it with html that has the notes in an <aside>"],
]);

const target = <Options extends v.UnionOptions>(expects: string, options: Options): Raw<v.InferOutput<v.UnionSchema<Options, undefined>>> => unlessLater(oneOf(expects, options), TARGETS);

const ONE = "{ slide } or { element }";

const THINGS = "{ slide }, { slides }, { element } or { elements }";

const PlaceSchema: Raw<DeckPlace> = oneOf("{ deck: true }, { slide } or { element }", [deck, slide, element]);

const WrittenSchema: Raw<DeckWritten> = target(ONE, [slide, element]);

const ThingsSchema: Raw<DeckThings> = target(THINGS, [slide, element, ...several]);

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

const SettableOptions = [slide, element, ...several, WhereSchema, deck, closed({ theme: described(v.literal(true), "What the slides share.") })] as const;

const SettableSchema: Raw<DeckSettable> = target(`${THINGS.replace(" or", ",")}, { where }, { deck: true } or { theme: true }`, SettableOptions);

const HTML =
  "Slides, each a `<section>`, or elements. Ordinary HTML and CSS with a `<style>`, classes and shorthands, on a canvas of 1920 by 1080 px. Pictures are `<img src=\"file:ID\" alt>`, charts `<chart>`, notes an `<aside>` in the section.";

const IN_HTML = "send html";

const ContentSchema: Raw<DeckContent> = unlessLater(closed({ html: described(told(v.pipe(v.string(), v.regex(QUOTE_PATTERN)), "the HTML of slides or elements, as text"), HTML) }), new Map([["text", IN_HTML], ["markdown", IN_HTML]]));

const SideSchema: Raw<DeckSide> = described(v.picklist(["before", "after", "start", "end"]), "Beside it, or first or last in it.");

const guard = {
  ifHash: v.exactOptional(described(told(v.union([v.string(), IdsSchema]), "the hash of the slide or element as you read it, or a list of one for each"), "The 8 digits after the id of each, as you read them. Refused when they do not match what is there now.")),
  force: v.exactOptional(described(v.boolean(), "In place of `ifHash`: whatever is there now may go.")),
};

const STYLE = "CSS properties one by one, no shorthands: `{ \"left\": \"128px\" }`. `null` removes one.";

const ATTRS =
  "Of elements: `class`, `alt`, `step` and the like. Of slides: `skipped`, `transition`. Of the deck: `title`, `size`, `cover`. Of the theme: `{ \"colors\": { \"accent\": \"#1a7fc2\" }, \"fonts\": {}, \"kinds\": { \"h1\": { \"font-size\": \"96px\" } }, \"styles\": { \"caption\": {} } }`.";

const FORMS = [
  closed({ op: v.literal("insert"), at: PlaceSchema, side: SideSchema, content: ContentSchema }),
  closed({ op: v.literal("replace"), target: WrittenSchema, content: ContentSchema, ...guard }),
  closed({ op: v.literal("delete"), target: ThingsSchema, ...guard }),
  closed({ op: v.literal("move"), target: ThingsSchema, to: PlaceSchema, side: SideSchema }),
  closed({ op: v.literal("copy"), target: ThingsSchema, to: PlaceSchema, side: SideSchema }),
  closed({
    op: v.literal("set"),
    target: SettableSchema,
    style: v.exactOptional(described(mapOf({ key: v.string(), value: told(v.nullable(v.string()), "text or null") }), STYLE)),
    attrs: v.exactOptional(described(JsonObjectSchema, ATTRS)),
  }),
] as const;

const OpSchema: Raw<DeckOp> = unlessLater(
  v.variant("op", FORMS),
  new Map([
    ["format", "replace the whole text with html that has <b>, <i> or a <span style>"],
    ["restore", "list the revisions with state_history, and restore one with state_commit"],
  ]),
);

const kind = <K extends DeckView["kind"]>(name: K, description: string): Raw<K> => described(v.literal(name), description);

const ViewsSchema = v.variant("kind", [
  closed({ kind: kind("outline", "Every slide in one line.") }),
  closed({ kind: kind("slide", "One slide as HTML, with the hash of it and of its elements."), id: v.string() }),
  closed({ kind: kind("element", "One element as HTML, with the hash of it and of what it holds."), id: v.string() }),
  closed({ kind: kind("search", "Where some words are."), text: v.pipe(v.string(), v.regex(QUOTE_PATTERN)) }),
  closed({ kind: kind("since", "What is new, changed or gone after the commit `seq`."), seq: CountSchema }),
  closed({ kind: kind("theme", "The colours, the fonts and the styles that the slides share, as a `<style>`.") }),
]);

const LATER_VIEWS = new Map([
  ["layout", "look at the page with pages_render"],
  ["at", "list the revisions with state_history, and get one with state_get"],
]);

const ViewSchema: Raw<DeckView> = unlessLater(ViewsSchema, LATER_VIEWS);

const request = { opId: OpIdSchema, pageId: PageIdSchema };

export const DeckEditSchema: Raw<DeckEditParams> = v.object({ ...request, ops: v.pipe(v.array(OpSchema), v.minLength(1)) });

export const DeckReadSchema: Raw<DeckReadParams> = v.object({ pageId: PageIdSchema, view: ViewSchema });

/** The params of the tools of decks as a list of tools shows them. */
export const DECK_TOOL_PARAMS: { readonly [T in keyof DeckTools]: Raw<unknown> } = {
  deck_edit: v.object({ ...request, ops: listedOps(FORMS) }),
  deck_read: DeckReadSchema,
};
