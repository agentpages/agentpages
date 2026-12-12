import { insteadOf, type TypeInfo, TypeInfoSchema } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { ok, type Outcome, type Owned, owned, refuse } from "../pipeline/index.js";
import { typeKey, TYPES_PREFIX } from "./keys.js";

const MOST_SEARCHED = 100;

/** The type with an id, or a refusal that names the types there are. */
export const typeNamed = async (tx: Reader, typeId: string): Promise<Outcome<Owned<TypeInfo>>> => {
  const stored = await tx.get(typeKey(typeId));
  if (stored !== undefined) return ok(owned(TypeInfoSchema, stored));
  const rows = await tx.scan({ prefix: TYPES_PREFIX, limit: MOST_SEARCHED });
  return refuse({ error: "NotFound", message: `There is no type ${typeId}. ${insteadOf(typeId, rows.map(([key]) => key.slice(TYPES_PREFIX.length)))}` });
};

/** What is told that asks for a version a page or a type does not have. Every version from 1 on is kept. */
export const noVersion = (named: string, { asked, version }: { asked: number; version: number }): Outcome<never> =>
  refuse({ error: "NotFound", message: `${named} has no version ${asked}. It has ${version === 1 ? "only version 1" : `1 to ${version}`}. Without a version you get the newest.` });
