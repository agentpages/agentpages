import * as v from "valibot";
import { isTooDeep, MOST_DEEP } from "../common/depth.js";
import { OpIdSchema, PageIdSchema } from "../common/inputs.js";
import { QUOTE_PATTERN } from "../common/patterns.js";
import { closed, CountSchema, described, DescriptionSchema, IdSchema, JsonObjectSchema, oneOf, type Raw, told } from "../common/schemas.js";
import { listedOps } from "../documents/listed-ops.js";
import type { BoardEditParams, BoardLook, BoardReadParams, BoardTools } from "./tools.js";
import type { BoardArrange, BoardBox, BoardOp, BoardPoint, BoardProperties, BoardSpot, BoardTarget, BoardView, NewBoardElement } from "./types.js";
import {
  BOARD_COLORS,
  BOARD_FILLS,
  BOARD_HEADS,
  BOARD_KINDS,
  BOARD_POINTS_PATTERN,
  BOARD_SHAPES,
  BOARD_STROKE_STYLES,
  BOARD_STROKE_WIDTHS,
  BOARD_TEXT_ALIGNS,
  BOARD_TEXT_PATTERN,
  BOARD_TEXT_SIZES,
  MOST_COORDINATE,
  MOST_SIDE,
} from "./values.js";

const whole = (least: number, most: number): Raw<number> => told(v.pipe(v.number(), v.integer(), v.minValue(least), v.maxValue(most)), `a whole number from ${least} to ${most}`);

const CoordinateSchema = whole(-MOST_COORDINATE, MOST_COORDINATE);

const SideSchema = whole(1, MOST_SIDE);

const GapSchema = described(whole(0, MOST_SIDE), "The room between two elements, in board units.");

const RefSchema: Raw<string> = described(told(v.string(), "the id of an element"), "The id of an element, also of one that an earlier op of the call gives.");

const PointSchema: Raw<BoardPoint> = closed({ x: CoordinateSchema, y: CoordinateSchema });

const SpanSchema = whole(1, 2 * MOST_COORDINATE);

const BoxSchema: Raw<BoardBox> = closed({ x: CoordinateSchema, y: CoordinateSchema, w: SpanSchema, h: SpanSchema });

export const SizeSchema: Raw<[number, number]> = told(v.strictTuple([SideSchema, SideSchema]), "a list of exactly two whole numbers, the width and the height, such as [200, 100]");

const EndSchema: Raw<string | BoardPoint> = told(oneOf("the id of an element or { x, y }", [v.string(), PointSchema]), "the id of an element or { \"x\": 0, \"y\": 0 }");

const PROPERTIES = {
  size: v.exactOptional(described(SizeSchema, "Width and height.")),
  shape: v.exactOptional(v.picklist(BOARD_SHAPES)),
  fill: v.exactOptional(v.picklist(BOARD_FILLS)),
  color: v.exactOptional(described(v.picklist(BOARD_COLORS), "Of the words, the line or the outline.")),
  "stroke-width": v.exactOptional(v.picklist(BOARD_STROKE_WIDTHS)),
  "stroke-style": v.exactOptional(v.picklist(BOARD_STROKE_STYLES)),
  text: v.exactOptional(described(told(v.pipe(v.string(), v.regex(BOARD_TEXT_PATTERN)), "text of at most 4000 characters"), "Plain words, at most 4000 characters. `\\n` breaks a line.")),
  "text-size": v.exactOptional(v.picklist(BOARD_TEXT_SIZES)),
  "text-align": v.exactOptional(v.picklist(BOARD_TEXT_ALIGNS)),
  from: v.exactOptional(described(EndSchema, "Where a line begins. It follows an element that it names.")),
  to: v.exactOptional(EndSchema),
  head: v.exactOptional(described(v.picklist(BOARD_HEADS), "Which ends of a line have an arrow head. `end` when you leave it out.")),
  points: v.exactOptional(described(told(v.pipe(v.string(), v.regex(BOARD_POINTS_PATTERN)), 'steps of whole numbers, such as "4,0 3,2"'), "The steps of a pen stroke as `dx,dy dx,dy`, the first from `at`.")),
  file: v.exactOptional(described(IdSchema, "The id of a file of the page.")),
  alt: v.exactOptional(described(DescriptionSchema, "What a picture shows.")),
};

const PropertiesSchema: Raw<BoardProperties> = closed(PROPERTIES);

const MAKING = {
  id: v.exactOptional(described(IdSchema, "An id of your choice, for later ops to name it by.")),
  kind: v.picklist(BOARD_KINDS),
  at: v.exactOptional(described(told(v.strictTuple([CoordinateSchema, CoordinateSchema]), "a list of exactly two whole numbers, x and y, such as [200, 100]"), "The top left corner, when the op gives no place.")),
};

const ElementSchema: Raw<NewBoardElement> = closed({
  ...MAKING,
  holds: v.exactOptional(v.array(v.lazy(() => ElementSchema))),
  ...PROPERTIES,
});

/** An element as the list of tools shows it, which no schema of a tool can do for what holds its own like. */
const ListedElementSchema = closed({
  ...MAKING,
  holds: v.exactOptional(described(v.array(JsonObjectSchema), "Of a group: the elements in it, each written as this one is.")),
  ...PROPERTIES,
});

const WhereSchema = closed({
  kind: v.exactOptional(v.picklist(BOARD_KINDS)),
  fill: v.exactOptional(v.picklist(BOARD_FILLS)),
  in: v.exactOptional(described(RefSchema, "The group it is in.")),
  text: v.exactOptional(described(v.pipe(v.string(), v.regex(QUOTE_PATTERN)), "Words that it says.")),
});

const TargetSchema: Raw<BoardTarget> = oneOf("{ element }, { elements } or { where }", [
  closed({ element: RefSchema }),
  closed({ elements: v.array(RefSchema) }),
  closed({ where: described(WhereSchema, "Every element that has all of these. `{}` is all there are.") }),
]);

const SpotSchema: Raw<BoardSpot> = oneOf("{ x, y }, { beside, side, gap? } or { free: true }", [
  PointSchema,
  closed({ beside: RefSchema, side: v.picklist(["right", "left", "below", "above"]), gap: v.exactOptional(GapSchema) }),
  closed({ free: described(v.literal(true), "Where there is room.") }),
]);

const gap = v.exactOptional(GapSchema);

const ArrangeSchema: Raw<BoardArrange> = v.variant("as", [
  closed({ as: v.picklist(["row", "column"]), gap }),
  closed({ as: v.literal("grid"), columns: v.exactOptional(SideSchema), gap }),
  closed({ as: described(v.literal("flow"), "Along the lines between them."), direction: v.exactOptional(v.picklist(["right", "down"])), gap }),
  closed({ as: described(v.literal("tidy"), "Where they are, moved apart and lined up.") }),
]);

const PlaceSchema = oneOf("{ element } or { board: true }", [closed({ element: RefSchema }), closed({ board: v.literal(true) })]);

/** The op that makes elements, in one form of them. */
const insertOf = <T>(element: Raw<T>) =>
  closed({ op: v.literal("insert"), elements: v.array(element), at: v.exactOptional(SpotSchema), arrange: v.exactOptional(ArrangeSchema), in: v.exactOptional(RefSchema) });

/** The op that changes properties, in one form of them. */
const setOf = <T>(properties: Raw<T>) => closed({ op: v.literal("set"), target: TargetSchema, set: properties });

const ListedPropertiesSchema = described(JsonObjectSchema, "The properties to change, as `elements` has them: `{ \"text\": \"Ship\", \"fill\": \"green\" }`.");

/** The ops that have one form. */
const OTHERS = [
  closed({ op: v.literal("place"), target: TargetSchema, at: SpotSchema, arrange: v.exactOptional(ArrangeSchema) }),
  closed({ op: v.literal("move"), target: TargetSchema, to: PlaceSchema, side: described(v.picklist(["before", "after", "start", "end"]), "What is later is painted over what is before it.") }),
  closed({ op: v.literal("copy"), target: TargetSchema, at: v.exactOptional(SpotSchema) }),
  closed({
    op: v.literal("delete"),
    target: TargetSchema,
    ifHash: v.exactOptional(described(told(v.union([v.string(), v.array(v.string())]), "the hash of the element as you read it, or a list of one for each"), "The 8 digits after the id of each, as you read them. Refused when they do not match what is there now.")),
    force: v.exactOptional(described(v.boolean(), "In place of `ifHash`: whatever is there now may go.")),
  }),
] as const;

const OpSchema: Raw<BoardOp> = v.variant("op", [insertOf(ElementSchema), setOf(PropertiesSchema), ...OTHERS]);

const DEPTH = `ops whose elements are at most ${String(MOST_DEEP)} deep in each other`;

const ShallowSchema: Raw<unknown> = told(
  v.pipe(
    v.unknown(),
    v.rawCheck(({ dataset, addIssue }) => {
      if (dataset.typed && isTooDeep(dataset.value)) addIssue({ expected: DEPTH });
    }),
  ),
  DEPTH,
);

/** The ops, whose elements are looked through only when they are not too deep in each other. */
export const OpsSchema: Raw<BoardOp[]> = v.pipe(ShallowSchema, v.pipe(v.array(OpSchema), v.minLength(1)));

const kind = <K extends BoardView["kind"]>(name: K, description: string): Raw<K> => described(v.literal(name), description);

/** The views that need no more than the board as it is. */
const SHOWN = [
  closed({ kind: kind("board", "Every element in one line.") }),
  closed({ kind: kind("element", "All of one element, and the lines that are bound to it."), id: v.string() }),
  closed({ kind: kind("region", "What touches a part of the board."), box: BoxSchema }),
  closed({ kind: kind("search", "The elements that say some words."), text: v.pipe(v.string(), v.regex(QUOTE_PATTERN)) }),
] as const;

const ViewSchema: Raw<BoardView> = v.variant("kind", [...SHOWN, closed({ kind: kind("since", "What is new, changed or gone after the commit `seq`."), seq: CountSchema })]);

/** What the model `BOARD` takes as a view. */
export const LookSchema: Raw<BoardLook> = v.variant("kind", [...SHOWN, closed({ kind: v.literal("since"), was: v.array(v.instance(Uint8Array)) })]);

const request = { opId: OpIdSchema, pageId: PageIdSchema };

export const BoardEditSchema: Raw<BoardEditParams> = v.object({ ...request, ops: OpsSchema });

export const BoardReadSchema: Raw<BoardReadParams> = v.object({ pageId: PageIdSchema, view: ViewSchema });

/** The params of the tools of boards as a list of tools shows them. */
export const BOARD_TOOL_PARAMS: { readonly [T in keyof BoardTools]: Raw<unknown> } = {
  board_edit: v.object({ ...request, ops: listedOps([insertOf(ListedElementSchema), setOf(ListedPropertiesSchema), ...OTHERS]) }),
  board_read: BoardReadSchema,
};
