import { parseSync, type TSSignature, type TSTupleElement, type TSType, type TSTypeReference } from "oxc-parser";
import { RULES, type RuleName } from "./rules.ts";
import { ANYTHING, array, type Bounds, type Field, format, later, literal, object, record, type Shape, simple, tuple, union } from "./values.ts";
import { numberIn, typeBlocks } from "./spec.ts";

/** Section 2.1 of the spec: the rule a field follows, by its name. Every number is a count unless named here. */
const FIELD_RULES: Record<string, RuleName> = {
  collection: "id",
  id: "id",
  typeId: "id",
  threadId: "id",
  format: "id",
  requestId: "id",
  part: "id",
  pageId: "uuid",
  opId: "uuid",
  updatedAt: "timestamp",
  createdAt: "timestamp",
  at: "timestamp",
  title: "name",
  name: "name",
  mimeType: "name",
  description: "description",
  quote: "description",
  body: "body",
  guides: "body",
  topic: "id",
  topics: "id",
  blob: "base64",
  update: "base64",
  state: "base64",
  limit: "limit",
  cursor: "cursor",
  "Capability.version": "version",
  "DocQuote.find": "quote",
  "DocView.text": "quote",
  "DeckQuote.find": "quote",
  "PartBox.x": "place",
  "PartBox.y": "place",
  ratio: "measure",
  least: "measure",
  color: "color",
  behind: "color",
  "DeckView.text": "quote",
  "NewBoardElement.at": "coordinate",
  "BoardProperties.size": "boardSide",
  "BoardProperties.text": "boardText",
  "BoardProperties.points": "points",
  "BoardProperties.file": "id",
  "BoardProperties.alt": "description",
  "BoardPoint.x": "coordinate",
  "BoardPoint.y": "coordinate",
  "BoardSpot.x": "coordinate",
  "BoardSpot.y": "coordinate",
  "BoardSpot.gap": "gap",
  "BoardArrange.gap": "gap",
  "BoardArrange.columns": "columns",
  "BoardBox.x": "coordinate",
  "BoardBox.y": "coordinate",
  "BoardBox.w": "span",
  "BoardBox.h": "span",
  "boxes.x": "whole",
  "boxes.y": "whole",
  "boxes.w": "whole",
  "boxes.h": "whole",
  "BoardFinding.elements": "id",
  "BoardFinding.element": "id",
  "BoardFinding.line": "id",
  "BoardFinding.size": "boardSide",
  "BoardView.text": "quote",
  "where.text": "quote",
  "viewport.width": "side",
  "viewport.height": "side",
};

/** Sections 5.7 to 5.9: the id of a block, a slide or an element is what the Store finds it by, and any text can be looked for. */
const UNRULED = new Set(["DocView.id", "DeckView.id", "DeckFill.id", "section.id", "BoardView.id"]);

/** Sections 5.7 to 5.9: the types whose fields are all there are. */
const CLOSED = new Set([
  "DocTarget", "DocQuote", "DocBlocks", "DocPlaces", "DocContent", "DocOp", "DocView",
  "DeckPlace", "DeckThings", "DeckWhere", "DeckQuote", "DeckCells", "DeckWorded", "DeckSettable", "DeckWritten", "DeckContent", "DeckInserted", "DeckFill", "section", "DeckOp", "DeckView",
  "BoardPoint", "BoardBox", "BoardProperties", "NewBoardElement", "BoardTarget", "where", "BoardSpot", "BoardArrange", "BoardOp", "to", "BoardView",
]);

/** Section 5.9: the fields whose types are held to rules of their own there. */
const OF_THEIR_OWN = new Set(["boxes"]);

/** The keys of these maps are ids. A key of `exports` is also not `pdf`. */
const KEY_RULES: Record<string, RuleName> = { collections: "id", guides: "id", exports: "exportFormat" };

/** The items of these lists are ids. */
const ITEM_RULES: Record<string, RuleName> = { parts: "id" };

const MAX_PARTS = numberIn(/such as slides, at most (\d+)\. The view/u);

/** Sections 4.5, 5.4 and 5.5: a thread has at least one entry, a render at most so many diagnostics. */
const LIST_BOUNDS: Record<string, Bounds> = {
  entries: { min: 1, max: Infinity },
  diagnostics: { min: 0, max: numberIn(/At most (\d+) diagnostics are returned/u) },
  findings: { min: 0, max: numberIn(/A `PartReport` has at most (\d+) of them/u) },
  "LayoutFinding.elements": { min: 1, max: 2 },
  parts: { min: 0, max: MAX_PARTS },
  reports: { min: 0, max: MAX_PARTS },
};

/** Fields the tables use in shorthand and no `ts` block declares. */
const UNDECLARED_FIELDS: Record<string, string> = {
  cursor: "string",
  limit: "number",
  since: "number",
  after: "Heads",
  waitMs: "number",
  blob: "string",
  baseVersion: "number",
  threadId: "string",
  format: "string",
  states: "boolean",
};

const FILLED: Bounds = { min: 1, max: Infinity };

const KEYWORDS: Record<string, string> = {
  TSStringKeyword: "string",
  TSBooleanKeyword: "boolean",
  TSNullKeyword: "null",
  TSUnknownKeyword: "unknown",
};

const OPAQUE: Shape = record(ANYTHING);

const declaredFields = new Map(
  [...typeBlocks.matchAll(/^ {2}(\w+)\??: (.+);$/gmu)].map((match) => [match[1] ?? "", match[2] ?? ""]),
);

const fieldType = (name: string): string => {
  const type = declaredFields.get(name) ?? UNDECLARED_FIELDS[name];
  if (type === undefined) throw new Error(`The spec never gives ${name} a type.`);
  return type;
};

/** Writes a table cell such as `{ scope, cursor? }` as a TypeScript type. */
export const typeOfCell = (cell: string): string =>
  cell.replaceAll(/(?<=[{,]\s*)(\w+)(\??)(?=\s*[,}])/gu, (_, ...[name = "", optional = ""]: string[]) =>
    `${name}${optional}: ${fieldType(name)}`,
  );

const declarations = new Map<string, TSType | TSSignature[]>();

parseSync("spec.ts", typeBlocks).program.body.forEach((statement) => {
  if (statement.type === "TSTypeAliasDeclaration") declarations.set(statement.id.name, statement.typeAnnotation);
  if (statement.type === "TSInterfaceDeclaration") declarations.set(statement.id.name, statement.body.body);
});

export const declaredNames: string[] = [...declarations.keys()];

function ruled(shape: Shape, rule: RuleName | undefined): Shape {
  if (rule === undefined) return shape;
  if (shape.items !== undefined) return tuple(shape.items.map((item) => ruled(item, rule)));
  if (shape.options !== undefined) return union(shape.options.map((option) => ruled(option, rule)));
  if (shape.item !== undefined) return (shape.kind === "record" ? record : array)(ruled(shape.item, rule));
  return shape.kind === RULES[rule].base ? format(rule) : shape;
}

const bounded = (shape: Shape, bounds: Bounds | undefined): Shape =>
  bounds !== undefined && shape.item !== undefined ? array(shape.item, bounds) : shape;

const itemized = (shape: Shape, rule: RuleName | undefined): Shape =>
  rule !== undefined && shape.item !== undefined ? array(ruled(shape.item, rule)) : shape;

const keyed = (shape: Shape, rule: RuleName | undefined): Shape =>
  rule !== undefined && shape.kind === "record" && shape.item !== undefined ? record(shape.item, RULES[rule]) : shape;

const keyOf = (member: TSSignature): string => {
  if (member.type !== "TSPropertySignature") return "";
  if (member.key.type === "Identifier") return member.key.name;
  return member.key.type === "Literal" ? String(member.key.value) : "";
};

const fieldOf = (member: TSSignature, parent: string): Field[] => {
  const name = keyOf(member);
  if (member.type !== "TSPropertySignature" || name === "") return [];
  if (member.typeAnnotation === null) throw new Error("A field without a type.");
  const path = `${parent}.${name}`;
  const rule = UNRULED.has(path) ? undefined : (FIELD_RULES[path] ?? FIELD_RULES[name]);
  const declared = ruled(shapeOf(member.typeAnnotation.typeAnnotation, name), rule);
  return [{ name, optional: member.optional, shape: bounded(itemized(keyed(declared, KEY_RULES[name]), ITEM_RULES[name]), LIST_BOUNDS[path] ?? LIST_BOUNDS[name]) }];
};

const objectOf = (members: TSSignature[], parent: string): Shape =>
  object(
    members.flatMap((member) => fieldOf(member, parent)),
    CLOSED.has(parent),
  );

const literalValue = (node: TSType | undefined): unknown =>
  node?.type === "TSLiteralType" && node.literal.type === "Literal" ? node.literal.value : undefined;

const declaredAs = (name: string, parent: string): Shape => {
  const declared = declarations.get(name);
  if (declared === undefined) return OPAQUE;
  return Array.isArray(declared) ? objectOf(declared, parent) : shapeOf(declared, parent);
};

/** The types that are being read, one in the other. One that is in itself is read again when it is used. */
const reading = new Set<string>();

const named = (name: string, parent = ""): Shape => {
  if (reading.has(name)) return later(() => named(name));
  reading.add(name);
  const shape = declaredAs(name, OF_THEIR_OWN.has(parent) ? parent : name);
  reading.delete(name);
  return shape;
};

const referenceOf = (node: TSTypeReference, parent: string): Shape => {
  const name = node.typeName.type === "Identifier" ? node.typeName.name : "";
  const [first, second] = node.typeArguments?.params ?? [];
  if (name === "Record" && second !== undefined) return record(shapeOf(second, parent));
  if (name === "Omit" && first !== undefined) {
    return object(shapeOf(first, parent).fields.filter((field) => field.name !== literalValue(second)));
  }
  return named(name, parent);
};

const isNamed = (node: TSType, name: string): boolean => node.type === "TSTypeReference" && node.typeName.type === "Identifier" && node.typeName.name === name;

/** Section 5.8 (DECK-53): an insert from layouts has at least one slide. */
const listOf = (node: TSType, parent: string): Shape => array(shapeOf(node, parent), isNamed(node, "DeckFill") ? FILLED : undefined);

const tupleOf = (nodes: TSTupleElement[], parent: string): Shape =>
  tuple(nodes.map((node) => {
    if (node.type === "TSOptionalType" || node.type === "TSRestType") throw new Error("A list of the spec has an item that may be absent.");
    return shapeOf(node, parent);
  }));

const compositeOf = (node: TSType, parent: string): Shape => {
  if (node.type === "TSArrayType") return listOf(node.elementType, parent);
  if (node.type === "TSTupleType") return tupleOf(node.elementTypes, parent);
  if (node.type === "TSUnionType") return union(node.types.map((option) => shapeOf(option, parent)));
  if (node.type === "TSIntersectionType") return object(node.types.flatMap((part) => shapeOf(part, parent).fields), CLOSED.has(parent));
  if (node.type === "TSLiteralType") return literal(literalValue(node));
  if (node.type === "TSTypeLiteral") return objectOf(node.members, parent);
  if (node.type === "TSTypeReference") return referenceOf(node, parent);
  throw new Error(`The spec uses ${node.type}, which these tests do not understand.`);
};

function shapeOf(node: TSType, parent: string): Shape {
  if (node.type === "TSNumberKeyword") return format("count");
  return simple(KEYWORDS[node.type] ?? "") ?? compositeOf(node, parent);
}

/** The shape of a type written in the spec, such as `Document` or `{ file: FileInfo }`. */
export const shapeOfType = (type: string, name = ""): Shape => {
  const [statement] = parseSync("cell.ts", `type Cell = ${type};`).program.body;
  if (statement?.type !== "TSTypeAliasDeclaration") throw new Error(`Not a type: ${type}`);
  return shapeOf(statement.typeAnnotation, name);
};

/** Section 5 (STORE-10): the fields that a tool asks more of than section 2.1 does. */
const INPUT_RULES: Record<string, RuleName> = {
  blob: "filled",
  body: "written",
  html: "quote",
  mimeType: "mediaType",
  nth: "ordinal",
  row: "ordinal",
  col: "ordinal",
  colspan: "ordinal",
  rowspan: "ordinal",
  connectDomains: "origin",
  resourceDomains: "origin",
  frameDomains: "origin",
  baseUriDomains: "origin",
};

/** The lists of which an empty one asks for nothing. */
const NEVER_EMPTY = new Set(["ops", "topics", "blocks"]);

const saying = (shape: Shape): Shape => union((shape.options ?? [shape]).map(({ fields }) => object(fields.map((field) => ({ ...field, shape: format("quote") })), true)));

/** Whether a field is what an insert brings to a prose document, which is never blank. */
const isBrought = ({ name, shape }: Field, owner: Shape): boolean =>
  name === "content" && owner.fields.some((field) => field.name === "side") && (shape.options ?? []).some(({ fields }) => fields.some((field) => field.name === "markdown"));

const inputField = (field: Field, owner: Shape): Field => ({ ...field, shape: isBrought(field, owner) ? saying(field.shape) : asInput(field.shape, field.name) });

const simpleInput = (shape: Shape, name: string): Shape => {
  const rule = INPUT_RULES[name];
  return rule === undefined || shape.kind === "literal" ? shape : format(rule);
};

/** Section 5 (STORE-9): what a tool takes where a method takes `shape`. Every object in it is closed. */
export function asInput(shape: Shape, name = ""): Shape {
  const { kind, options, item, items, fields, key, bounds } = shape;
  if (items !== undefined) return tuple(items.map((each) => asInput(each, name)));
  if (options !== undefined) return union(options.map((option) => asInput(option, name)));
  if (item !== undefined) return kind === "record" ? record(asInput(item), key) : array(asInput(item, name), NEVER_EMPTY.has(name) ? FILLED : bounds);
  return kind === "object" ? object(fields.map((field) => inputField(field, shape)), true) : simpleInput(shape, name);
}
