import { parseSync, type TSSignature, type TSType, type TSTypeReference } from "oxc-parser";
import { RULES, type RuleName } from "./rules.ts";
import { ANYTHING, array, type Bounds, type Field, format, literal, object, record, type Shape, simple, union } from "./values.ts";
import { numberIn, typeBlocks } from "./spec.ts";

/** Section 2.1 of the spec: the rule a field follows, by its name. Every number is a count unless named here. */
const FIELD_RULES: Record<string, RuleName> = {
  collection: "id",
  id: "id",
  typeId: "id",
  threadId: "id",
  format: "id",
  requestId: "id",
  pageId: "uuid",
  opId: "uuid",
  viewId: "uuid",
  key: "id",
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
  "viewport.width": "side",
  "viewport.height": "side",
};

/** Section 5.7: the id of a block is what the Store finds it by, and any text can be looked for. */
const UNRULED = new Set(["DocView.id"]);

/** Section 5.7: the types whose fields are all there are. */
const CLOSED = new Set(["DocTarget", "DocQuote", "DocBlocks", "DocPlaces", "DocContent", "DocOp", "DocView"]);

/** The keys of these maps are ids. A key of `exports` is also not `pdf`. */
const KEY_RULES: Record<string, RuleName> = { collections: "id", guides: "id", exports: "exportFormat" };

/** Sections 5.4 and 5.5: a thread has at least one entry, a render at most so many diagnostics. */
const LIST_BOUNDS: Record<string, Bounds> = {
  entries: { min: 1, max: Infinity },
  diagnostics: { min: 0, max: numberIn(/At most (\d+) diagnostics are returned/u) },
};

/** Fields the tables use in shorthand and no `ts` block declares. */
const UNDECLARED_FIELDS: Record<string, string> = {
  cursor: "string",
  limit: "number",
  since: "number",
  after: "Heads",
  waitMs: "number",
  viewId: "string",
  blob: "string",
  baseVersion: "number",
  threadId: "string",
  format: "string",
};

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
  if (shape.options !== undefined) return union(shape.options.map((option) => ruled(option, rule)));
  if (shape.item !== undefined) return (shape.kind === "record" ? record : array)(ruled(shape.item, rule));
  return shape.kind === RULES[rule].base ? format(rule) : shape;
}

const bounded = (shape: Shape, bounds: Bounds | undefined): Shape =>
  bounds !== undefined && shape.item !== undefined ? array(shape.item, bounds) : shape;

const keyed = (shape: Shape, rule: RuleName | undefined): Shape =>
  rule !== undefined && shape.kind === "record" && shape.item !== undefined ? record(shape.item, RULES[rule]) : shape;

const fieldOf = (member: TSSignature, parent: string): Field[] => {
  if (member.type !== "TSPropertySignature" || member.key.type !== "Identifier") return [];
  if (member.typeAnnotation === null) throw new Error("A field without a type.");
  const { name } = member.key;
  const path = `${parent}.${name}`;
  const rule = UNRULED.has(path) ? undefined : (FIELD_RULES[path] ?? FIELD_RULES[name]);
  const declared = ruled(shapeOf(member.typeAnnotation.typeAnnotation, name), rule);
  return [{ name, optional: member.optional, shape: bounded(keyed(declared, KEY_RULES[name]), LIST_BOUNDS[name]) }];
};

const objectOf = (members: TSSignature[], parent: string): Shape =>
  object(
    members.flatMap((member) => fieldOf(member, parent)),
    CLOSED.has(parent),
  );

const literalValue = (node: TSType | undefined): unknown =>
  node?.type === "TSLiteralType" && node.literal.type === "Literal" ? node.literal.value : undefined;

const named = (name: string): Shape => {
  const declared = declarations.get(name);
  if (declared === undefined) return OPAQUE;
  return Array.isArray(declared) ? objectOf(declared, name) : shapeOf(declared, name);
};

const referenceOf = (node: TSTypeReference, parent: string): Shape => {
  const name = node.typeName.type === "Identifier" ? node.typeName.name : "";
  const [first, second] = node.typeArguments?.params ?? [];
  if (name === "Record" && second !== undefined) return record(shapeOf(second, parent));
  if (name === "Omit" && first !== undefined) {
    return object(shapeOf(first, parent).fields.filter((field) => field.name !== literalValue(second)));
  }
  return named(name);
};

const compositeOf = (node: TSType, parent: string): Shape => {
  if (node.type === "TSArrayType") return array(shapeOf(node.elementType, parent));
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

const FILLED: Bounds = { min: 1, max: Infinity };

const saying = (shape: Shape): Shape => union((shape.options ?? []).map(({ fields }) => object(fields.map((field) => ({ ...field, shape: format("quote") })), true)));

const inputField = ({ name, optional, shape }: Field, owner: Shape): Field => {
  const isInserted = name === "content" && owner.fields.some((field) => field.name === "side");
  return { name, optional, shape: isInserted ? saying(shape) : asInput(shape, name) };
};

const simpleInput = (shape: Shape, name: string): Shape => {
  const rule = INPUT_RULES[name];
  return rule === undefined || shape.kind === "literal" ? shape : format(rule);
};

/** Section 5 (STORE-9): what a tool takes where a method takes `shape`. Every object in it is closed. */
export function asInput(shape: Shape, name = ""): Shape {
  const { kind, options, item, fields, key, bounds } = shape;
  if (options !== undefined) return union(options.map((option) => asInput(option, name)));
  if (item !== undefined) return kind === "record" ? record(asInput(item), key) : array(asInput(item, name), NEVER_EMPTY.has(name) ? FILLED : bounds);
  return kind === "object" ? object(fields.map((field) => inputField(field, shape)), true) : simpleInput(shape, name);
}
