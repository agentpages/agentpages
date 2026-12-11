import { type Problem, type Scope, TOOL_SCHEMAS, type TypeInfo, TypeInfoSchema } from "@agentpages/protocol";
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
  /** The model of each of its live collections. */
  models: ReadonlyMap<string, string>;
}

const ANYTHING: CompiledSchema = { check: () => [] };

/** A page of html, and a viewer's own scope, hold whatever is put there, and nothing live. */
const untyped = (ops: StoreOp[]): Typed => ({ wrong: firstMisfit(ops, () => ANYTHING), models: new Map() });

type Collections = TypeInfo["collections"];

const modelsIn = (collections: Collections): Map<string, string> =>
  new Map(Object.entries(collections).flatMap(([name, collection]): [string, string][] => ("live" in collection ? [[name, collection.live]] : [])));

/** The type of a page as it was declared last, if the page is of one. */
const declaredType = async (tx: Reader, page: Page): Promise<TypeInfo | undefined> => {
  const content = await currentContent(tx, page);
  return content.kind === "type" ? parsed(TypeInfoSchema, await tx.get(declaredKey(content.typeId))) : undefined;
};

/** The model of each live collection of a page. */
export const liveModels = async (tx: Reader, page: Page): Promise<ReadonlyMap<string, string>> => {
  const type = await declaredType(tx, page);
  return type === undefined ? new Map() : modelsIn(type.collections);
};

/** A format that the type of a page exports, as the type declares it. */
export const declaredExport = async (tx: Reader, { page, format }: { page: Page; format: string }): Promise<TypeInfo["exports"][string] | undefined> => {
  const exports = (await declaredType(tx, page))?.exports ?? {};
  return Object.hasOwn(exports, format) ? exports[format] : undefined;
};

/**
 * Section 6 of the spec: the first op that the type version the page names now does not allow, because the type does
 * not declare its collection, the collection is live and the op is not, or the other way round, or its data does not
 * match the schema. A collection is live in every version of its type, so it is so even while the version of the page
 * leaves it out. Only the schemas of the collections that the puts name are compiled.
 */
export const misfit = async (tx: Reader, { page, scope, ops, checks }: Fitting): Promise<Typed> => {
  if (scope === "viewer") return untyped(ops);
  const content = await currentContent(tx, page);
  if (content.kind !== "type") return untyped(ops);
  const [named, every] = await tx.getMany([typeVersionKey(content), declaredKey(content.typeId)]);
  const { typeId, version, collections } = parsed(TOOL_SCHEMAS.types_get.result, named);
  const ever = parsed(TypeInfoSchema, every).collections;
  const declared = new Map(Object.entries(collections));
  const wrong = firstMisfit(ops, (collection) => {
    const found = declared.get(collection);
    if (found === undefined || "live" in found) return found && "live";
    return checks.of({ typeId, version, collection }, found.schema);
  });
  return { wrong, models: modelsIn(ever) };
};
