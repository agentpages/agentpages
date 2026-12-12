import { type TypeInfo, TypeInfoSchema } from "@agentpages/protocol";
import { type FindTarget, ok, type Owned, owned, refuse } from "../pipeline/index.js";
import type { Agent } from "../access/principal.js";
import type { Value } from "@agentpages/storage";
import { typeNamed } from "./absent.js";
import { typeKey } from "./keys.js";

interface TypeId {
  typeId: string;
}

export type Type = Owned<TypeInfo>;

const typeOf = (stored: Value): Type => owned(TypeInfoSchema, stored);

/** A type that must exist. Every MCP principal may read it. */
export const existingType =
  <P extends TypeId>(): FindTarget<P, Type> =>
  ({ typeId }) => ({ names: {}, locks: [typeKey(typeId)], find: (_, tx) => typeNamed(tx, typeId) });

/** The type of `types_publish`: a new one, or one the caller owns. */
export const publishableType =
  <P extends TypeId>(): FindTarget<P, Type | null, Agent> =>
  ({ typeId }) => ({
    names: {},
    locks: [typeKey(typeId)],
    find: async ({ principal }, tx) => {
      const stored = await tx.get(typeKey(typeId));
      if (stored === undefined) return ok(null);
      const type = typeOf(stored);
      return type.owner === principal.subject
        ? ok(type)
        : refuse({ error: "Forbidden", message: `The type ${typeId} is another person's, and only its owner may publish a version of it. For a type of your own choose another typeId.` });
    },
  });
