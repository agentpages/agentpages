import { insteadOf, type Issue, type Problem, problemOf, type Scope, TOOL_SCHEMAS, type TypeInfo, TypeInfoSchema } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { currentContent, type Page } from "../pages/records.js";
import { parsed } from "../pipeline/index.js";
import type { CompiledSchema } from "../ports/compiler.js";
import type { StoreOp } from "../state/records.js";
import type { Checks } from "./checks.js";
import { declaredKey, typeVersionKey } from "./keys.js";

/** What may change the documents of a collection: puts whose data passes a check, or the ops of a live document. */
type Rule = CompiledSchema | "live";

/** The rule of a collection, or what is told of one that the type does not declare. */
type RuleOf = (collection: string) => Rule | { absent: string };

type Misfit = Issue & Required<Pick<Issue, "path">>;

/** What is wrong with an op on a page of a type. Whatever the type declares, a document can be deleted. */
const wrongWith = (op: StoreOp, ruleOf: RuleOf): Misfit[] => {
  if (op.op === "delete") return [];
  const rule = ruleOf(op.collection);
  if (rule === "live") return op.op === "put" ? [{ path: ["op"], message: `${op.collection} is live, so a put cannot change it. Use the tool that edits it, such as doc_edit for a document.` }] : [];
  if ("absent" in rule) return [{ path: ["collection"], message: rule.absent }];
  if (op.op !== "put") return [{ path: ["op"], message: `${op.op} is for a live collection, and ${op.collection} is not one. Send a put with the whole data.` }];
  return rule.check(op.data).map(({ path = [], message }) => ({ path: ["data", ...path], message }));
};

const misfits = (ops: StoreOp[], ruleOf: RuleOf): Problem | undefined => {
  const [first, ...rest] = ops.flatMap((op, opIndex) => wrongWith(op, ruleOf).map(({ path, message }): Issue => ({ path: ["ops", opIndex, ...path], message })));
  return first && problemOf([first, ...rest]);
};

export interface Fitting {
  page: Page;
  scope: Scope;
  ops: StoreOp[];
  checks: Checks;
}

/** What the type of a page makes of a commit. */
export interface Typed {
  /** What it does not allow. */
  wrong: Problem | undefined;
  /** The model of each of its live collections. */
  models: ReadonlyMap<string, string>;
}

const ANYTHING: CompiledSchema = { check: () => [] };

/** A page of html, and a viewer's own scope, hold whatever is put there, and nothing live. */
const untyped = (ops: StoreOp[]): Typed => ({ wrong: misfits(ops, () => ANYTHING), models: new Map() });

type Collections = TypeInfo["collections"];

const modelsIn = (collections: Collections): Map<string, string> =>
  new Map(Object.entries(collections).flatMap(([name, collection]): [string, string][] => ("live" in collection ? [[name, collection.live]] : [])));

/** The type of a page with every collection any of its versions declared. Nothing for a page of html. */
export const collectionsOf = async (tx: Reader, page: Page): Promise<TypeInfo | undefined> => {
  const content = await currentContent(tx, page);
  return content.kind === "type" ? parsed(TypeInfoSchema, await tx.get(declaredKey(content.typeId))) : undefined;
};

/** The model of each live collection of a page. */
export const liveModels = async (tx: Reader, page: Page): Promise<ReadonlyMap<string, string>> => modelsIn((await collectionsOf(tx, page))?.collections ?? {});

/** The formats that the type of a page exports, as the type declares them. */
export const exportsOf = async (tx: Reader, page: Page): Promise<ReadonlyMap<string, TypeInfo["exports"][string]>> => new Map(Object.entries((await collectionsOf(tx, page))?.exports ?? {}));

/**
 * Section 6 of the spec: every op that the type version the page names now does not allow, because the type does
 * not declare its collection, the collection is live and the op is not, or the other way round, or its data does not
 * match the schema. A collection is live in every version of its type, so it is so even while the version of the page
 * leaves it out. Only the schemas of the collections that the puts name are compiled.
 */
export const misfit = async (tx: Reader, { page, scope, ops, checks }: Fitting): Promise<Typed> => {
  if (scope !== "page") return untyped(ops);
  const content = await currentContent(tx, page);
  if (content.kind !== "type") return untyped(ops);
  const [named, every] = await tx.getMany([typeVersionKey(content), declaredKey(content.typeId)]);
  const { typeId, version, collections } = parsed(TOOL_SCHEMAS.types_get.result, named);
  const ever = parsed(TypeInfoSchema, every).collections;
  const declared = new Map(Object.entries(collections));
  const ruleOf: RuleOf = (collection) => {
    const found = declared.get(collection);
    if (found === undefined) return { absent: `the type of this page has no collection ${collection}. ${insteadOf(collection, [...declared.keys()])}` };
    if ("live" in found) return "live";
    return checks.of({ typeId, version, collection }, found.schema);
  };
  return { wrong: misfits(ops, ruleOf), models: modelsIn(ever) };
};
