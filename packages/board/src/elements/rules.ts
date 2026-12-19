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
  type BoardKind,
  DESCRIPTION_PATTERN,
  ID_PATTERN,
  MOST_BOARD_TEXT,
  MOST_COORDINATE,
  MOST_SIDE,
} from "@agentpages/protocol";
import { attributeFault, fitting, type KindRule, matching, oneOf, type PropertyFault, type PropertyWrite, type Rule, type Rules, wholeFrom } from "@agentpages/things";
import type { BoardEnd, StoredProperties } from "./types.js";

const COORDINATE = wholeFrom(-MOST_COORDINATE, MOST_COORDINATE);

const SIDE = wholeFrom(1, MOST_SIDE);

const pairOf = (each: Rule<number>, example: string): Rule<[number, number]> => ({
  allowed: `two numbers such as ${example}, each ${each.allowed}`,
  allows: (value): value is [number, number] => Array.isArray(value) && value.length === 2 && value.every(each.allows),
});

const isEnd = (value: object): boolean => {
  const names = Object.keys(value).toSorted().join(" ");
  if ("element" in value) return names === "element" && typeof value.element === "string" && ID_PATTERN.test(value.element);
  return names === "x y" && Object.values(value).every(COORDINATE.allows);
};

const END: Rule<BoardEnd> = {
  allowed: `an element such as {"element":"k3f9a"}, or a point such as {"x":640,"y":-320}, each ${COORDINATE.allowed}`,
  allows: (value): value is BoardEnd => typeof value === "object" && value !== null && isEnd(value),
};

const RULES: Rules<StoredProperties> = {
  at: pairOf(COORDINATE, "[120,-80]"),
  size: pairOf(SIDE, "[200,160]"),
  shape: oneOf(...BOARD_SHAPES),
  fill: oneOf(...BOARD_FILLS),
  color: oneOf(...BOARD_COLORS),
  "stroke-width": oneOf(...BOARD_STROKE_WIDTHS),
  "stroke-style": oneOf(...BOARD_STROKE_STYLES),
  text: matching(BOARD_TEXT_PATTERN, `at most ${String(MOST_BOARD_TEXT)} characters`),
  "text-size": oneOf(...BOARD_TEXT_SIZES),
  "text-align": oneOf(...BOARD_TEXT_ALIGNS),
  from: END,
  to: END,
  head: oneOf(...BOARD_HEADS),
  points: matching(BOARD_POINTS_PATTERN, "1 to 2000 steps of whole numbers such as 0,0 4,-2 3,1"),
  file: matching(ID_PATTERN, "the id of a file of the page"),
  alt: matching(DESCRIPTION_PATTERN, "at most 1024 characters that say what it shows"),
};

type Name = keyof StoredProperties;

const NAMES: Readonly<Record<BoardKind, readonly Name[]>> = {
  sticky: ["at", "size", "fill", "text", "text-size", "text-align"],
  text: ["at", "size", "color", "text", "text-size", "text-align"],
  shape: ["shape", "at", "size", "fill", "color", "stroke-width", "stroke-style", "text", "text-size", "text-align"],
  line: ["from", "to", "head", "color", "stroke-width", "stroke-style", "text"],
  pen: ["at", "points", "color", "stroke-width"],
  picture: ["at", "size", "file", "alt"],
  group: [],
};

/** The properties that elements of a kind have. */
export const propertiesOf = (kind: BoardKind): readonly (keyof StoredProperties)[] => NAMES[kind];

/** What is wrong with a property of an element of a kind as it is to be stored, if anything. */
export const propertyFault = (kind: BoardKind, write: PropertyWrite): PropertyFault | undefined => attributeFault({ names: NAMES[kind], rules: RULES }, write);

/** What is held of an element of a kind, without what it cannot have. */
export const heldOf = (kind: BoardKind, held: ReadonlyMap<string, unknown>): StoredProperties => fitting<StoredProperties>({ names: NAMES[kind], rules: RULES, held });

/** What a document of a board may hold of each kind. Only a group holds elements. */
export const KINDS: ReadonlyMap<string, KindRule> = new Map(
  BOARD_KINDS.map((kind) => [kind, { holds: new Set(kind === "group" ? BOARD_KINDS : null), fault: (write) => propertyFault(kind, write) }]),
);
