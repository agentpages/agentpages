import {
  htmlProblem,
  insteadOf,
  type Issue,
  type Problem,
  problemOf,
  schemaProblem,
  TOOL_SCHEMAS,
  type TypeInfo,
  TypeInfoSchema,
  type TypesPublishParams,
} from "@agentpages/protocol";
import { type Context, type Deps, type Handler, mutation, ok, type Outcome, parsed, refuse } from "../pipeline/index.js";
import type { Agent } from "../access/principal.js";
import type { Tx } from "@agentpages/storage";
import { declaredKey, rememberedBy, typeKey, typeVersionKey } from "./keys.js";
import { publishableType, type Type } from "./target.js";

type Publishing = Context<TypesPublishParams, Type | null, Agent>;

type Collections = TypeInfo["collections"];

type Collection = Collections[string];

/** A model the Store does not have, a schema that is not valid JSON Schema 2020-12 or refers to anything outside itself. */
const wrongIn = (collection: Collection, { compiler, capability: { state } }: Deps): readonly { path: readonly PropertyKey[]; message: string }[] => {
  if ("live" in collection) {
    const models = state?.models ?? [];
    return models.includes(collection.live) ? [] : [{ path: ["live"], message: `there is no model ${collection.live}. ${insteadOf(collection.live, models)}` }];
  }
  const compiled = compiler.compile(collection.schema);
  return "issues" in compiled ? compiled.issues.map(({ path = [], message }) => ({ path: ["schema", ...path], message })) : [];
};

/** Section 6 of the spec: what is wrong with every collection that cannot be declared so. */
const invalidCollections = ({ collections }: TypesPublishParams, deps: Deps): Problem | undefined => {
  const [first, ...rest] = Object.entries(collections).flatMap(([name, collection]) =>
    wrongIn(collection, deps).map(({ path, message }): Issue => ({ path: ["collections", name, ...path], message })),
  );
  return first && problemOf([first, ...rest]);
};

/** Every collection a version of the type ever declared. */
const declaredBy = async ({ params, target }: Publishing, tx: Tx): Promise<Collections> =>
  target === null ? {} : parsed(TypeInfoSchema, await tx.get(declaredKey(params.typeId))).collections;

/** The model a collection is live under in every version of a type that declares it, if any. */
const kindOf = (collection: Collection): string | undefined => ("live" in collection ? collection.live : undefined);

const changedKind = (declared: Collections, published: Collections): string | undefined =>
  Object.entries(declared)
    .filter(([name, was]) => {
      const collection = published[name];
      return collection !== undefined && kindOf(collection) !== kindOf(was);
    })
    .map(([name]) => name)
    .at(0);

const staleVersion = ({ typeId, baseVersion }: TypesPublishParams, current: number): string => {
  if (current === 0) return `There is no type ${typeId} yet, so its baseVersion must be 0.`;
  return `The type ${typeId} is at version ${current}, and you sent baseVersion: ${baseVersion}. Read it with types_get, make your change in what it has now, then send baseVersion: ${current}. For another type choose another typeId.`;
};

const refusal = ({ params, target }: Publishing, declared: Collections): Outcome<never> | undefined => {
  const current = target?.info.version ?? 0;
  const changed = changedKind(declared, params.collections);
  if (changed !== undefined) {
    return refuse({ error: "InvalidParams", message: `collections.${changed}: a collection that is live stays so under the same model, and one with a schema never becomes live. Declare it as it was, or give the new one another name.` });
  }
  return params.baseVersion === current
    ? undefined
    : refuse({ error: "Conflict", message: staleVersion(params, current) });
};

const publish = async (context: Publishing, tx: Tx): Promise<Outcome<TypeInfo>> => {
  const { params, principal, at } = context;
  const declared = await declaredBy(context, tx);
  const refused = refusal(context, declared);
  if (refused !== undefined) return refused;
  const topics = Object.keys(params.guides);
  topics.sort();
  const published = { ...params, topics, version: params.baseVersion + 1, updatedAt: at };
  const info = parsed(TypeInfoSchema, published);
  tx.put(typeVersionKey({ typeId: info.typeId, typeVersion: info.version }), published);
  tx.put(declaredKey(info.typeId), { ...info, collections: { ...declared, ...info.collections } });
  tx.put(typeKey(info.typeId), { ...info, owner: principal.subject });
  return ok(info);
};

export const typesPublish: Handler<TypesPublishParams, TypeInfo, Agent> = mutation(TOOL_SCHEMAS.types_publish, {
  target: publishableType(),
  remembers: ({ typeId }) => rememberedBy(typeId),
  malformed: invalidCollections,
  limits: ({ collections, content }, { limits }) =>
    htmlProblem({ html: content.html, limits }) ??
    Object.values(collections)
      .map((collection) => ("schema" in collection ? schemaProblem({ schema: collection.schema, limits }) : undefined))
      .find(Boolean),
  run: publish,
});
