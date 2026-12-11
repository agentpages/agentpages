import { type Problem, type Scope, TOOL_SCHEMAS, type TypeInfo, TreeNodeSchema, TypeInfoSchema, validate } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { currentContent, type Page } from "../pages/records.js";
import { parsed } from "../pipeline/index.js";
import type { CompiledSchema } from "../ports/compiler.js";
import type { StoreOp } from "../state/records.js";
import type { Checks } from "./checks.js";
import { declaredKey, typeVersionKey } from "./keys.js";

/** What may change the documents of a collection: puts whose data passes a check, or the ops of a live document. */
type Rule = CompiledSchema | "live";

/** The rule of a collection. Nothing when the type does not declare the collection. */
type RuleOf = (collection: string) => Rule | undefined;

/** What is wrong with an op on a page of a type. Whatever the type declares, a document can be deleted. */
const wrongWith = (op: StoreOp, ruleOf: RuleOf): string | undefined => {
  if (op.op === "delete") return undefined;
  const rule = ruleOf(op.collection);
  if (rule === undefined) return `the type does not declare the collection ${op.collection}`;
  if (op.op !== "put") return rule === "live" ? undefined : `the collection ${op.collection} is not live`;
  if (rule === "live") return `the collection ${op.collection} is live`;
  const [issue] = rule.check(op.data);
  return issue && `${["data", ...(issue.path ?? [])].join(".")}: ${issue.message}`;
};

const firstMisfit = (ops: StoreOp[], ruleOf: RuleOf): Problem | undefined =>
  ops
    .flatMap((op, opIndex): Problem[] => {
      const wrong = wrongWith(op, ruleOf);
      return wrong === undefined ? [] : [{ error: "InvalidParams", message: `op ${opIndex}: ${wrong}`, opIndex }];
    })
    .at(0);

export interface Fitting {
  page: Page;
  scope: Scope;
  ops: StoreOp[];
  checks: Checks;
}

/** What the type of a page makes of a commit. */
export interface Typed {
  /** The first op it does not allow. */
  wrong: Problem | undefined;
  /** Its collections that are trees. */
  trees: ReadonlySet<string>;
  /** The model of each of its live collections. */
  models: ReadonlyMap<string, string>;
}

const ANYTHING: CompiledSchema = { check: () => [] };

/** A page of html, and a viewer's own scope, hold whatever is put there, with no trees and nothing live. */
const untyped = (ops: StoreOp[]): Typed => ({ wrong: firstMisfit(ops, () => ANYTHING), trees: new Set(), models: new Map() });

/** Section 4.2 of the spec: the data of a tree document carries its position. */
const asNode = (schema: CompiledSchema): CompiledSchema => ({
  check: (data) => {
    const node = validate(TreeNodeSchema, data);
    return [...schema.check(data), ...(node.ok ? [] : node.issues)];
  },
});

type Collections = TypeInfo["collections"];

const treesIn = (collections: Collections): Set<string> =>
  new Set(
    Object.entries(collections)
      .filter(([, collection]) => "tree" in collection)
      .map(([name]) => name),
  );

const modelsIn = (collections: Collections): Map<string, string> =>
  new Map(Object.entries(collections).flatMap(([name, collection]): [string, string][] => ("live" in collection ? [[name, collection.live]] : [])));

/** The model of each live collection of a page. */
export const liveModels = async (tx: Reader, page: Page): Promise<ReadonlyMap<string, string>> => {
  const content = await currentContent(tx, page);
  if (content.kind !== "type") return new Map();
  return modelsIn(parsed(TypeInfoSchema, await tx.get(declaredKey(content.typeId))).collections);
};

/**
 * Section 6 of the spec: the first op that the type version the page names now does not allow, because the type does
 * not declare its collection, the collection is live and the op is not, or the other way round, or its data does not
 * match the schema or is no tree node in a collection that is a tree. A collection is a tree, or live, in every
 * version of its type, so it is one even while the version of the page leaves it out. Only the schemas of the
 * collections that the puts name are compiled.
 */
export const misfit = async (tx: Reader, { page, scope, ops, checks }: Fitting): Promise<Typed> => {
  if (scope === "viewer") return untyped(ops);
  const content = await currentContent(tx, page);
  if (content.kind !== "type") return untyped(ops);
  const [named, every] = await tx.getMany([typeVersionKey(content), declaredKey(content.typeId)]);
  const { typeId, version, collections } = parsed(TOOL_SCHEMAS.types_get.result, named);
  const ever = parsed(TypeInfoSchema, every).collections;
  const trees = treesIn(ever);
  const declared = new Map(Object.entries(collections));
  const wrong = firstMisfit(ops, (collection) => {
    const found = declared.get(collection);
    if (found === undefined || "live" in found) return found && "live";
    const check = checks.of({ typeId, version, collection }, found.schema);
    return trees.has(collection) ? asNode(check) : check;
  });
  return { wrong, trees, models: modelsIn(ever) };
};
