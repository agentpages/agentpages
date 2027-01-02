import { type Answer, type Failure, TOOL_SCHEMAS, type TypesGetResult, type TypesPublishParams, validate } from "@agentpages/protocol";
import type { Agent, Store } from "@agentpages/server";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { droppedSources } from "../frame/csp.js";

/** A type the server publishes itself. */
export type SeededType = Omit<TypesPublishParams, "opId" | "baseVersion">;

/** The owner of the types the server publishes. No user can be it. */
const SYSTEM: Agent = { kind: "agent", subject: "system" };

const UUID_PARTS = /(.{8})(.{4})(.{4})(.{4})(.{12}).*/u;

/** Rejects a type whose pages would not be allowed to load what it needs. */
export const requireSources = (origin: string, { typeId, content }: SeededType): void => {
  const dropped = droppedSources(origin, content.csp);
  if (dropped.length > 0) {
    throw new TypeError(`The type ${typeId} cannot load from ${dropped.join(", ")}: name a scheme, a host and a port with no path, outside the domain of ${origin}.`);
  }
};

/** The same `opId` for the same request, so that two processes that start together publish once. */
const opIdOf = (request: unknown): string =>
  createHash("sha256").update(JSON.stringify(request)).digest("hex").replace(UUID_PARTS, "$1-$2-$3-$4-$5");

const failureOf = (answer: Answer): Failure["error"] | undefined => (answer.kind === "failure" ? answer.failure.error : undefined);

/** The current version of a type. Nothing when the type does not exist. */
const currentOf = async (store: Store, typeId: string): Promise<TypesGetResult | undefined> => {
  const answer = await store.call({ tool: "types_get", input: { typeId }, principal: SYSTEM });
  if (failureOf(answer) === "NotFound") return undefined;
  const { result }: { kind: string; result?: unknown } = answer;
  const found = validate(TOOL_SCHEMAS.types_get.result, result);
  if (!found.ok) throw new Error(`The type ${typeId} cannot be read: ${failureOf(answer)}`);
  return found.value;
};

const isPublished = (type: SeededType, current: TypesGetResult | undefined): boolean => {
  if (current === undefined) return false;
  const { version: _version, updatedAt: _updatedAt, topics: _topics, ...published } = current;
  return isDeepStrictEqual(published, type);
};

const publish = async (store: Store, request: Omit<TypesPublishParams, "opId">): Promise<void> => {
  const answer = await store.call({ tool: "types_publish", input: { ...request, opId: opIdOf(request) }, principal: SYSTEM });
  if (answer.kind !== "result") throw new Error(`The type ${request.typeId} cannot be published: ${failureOf(answer)}`);
};

/** Makes the current version of a type what the server ships. It rejects when the Store refuses. */
export const seed = async (store: Store, type: SeededType): Promise<void> => {
  const current = await currentOf(store, type.typeId);
  if (!isPublished(type, current)) await publish(store, { ...type, baseVersion: current?.version ?? 0 });
};
