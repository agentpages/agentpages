import * as v from "valibot";
import { CountSchema, IdSchema, UuidSchema } from "../common/schemas.js";
import { exchange } from "../common/seal.js";
import type { ExchangeSchemas } from "../common/validate.js";
import { CommitSchema } from "../state/schemas.js";
import type { LiveCalls } from "./calls.js";

const named = { pageId: UuidSchema, collection: IdSchema, id: IdSchema };

export const LIVE_SCHEMAS: ExchangeSchemas<LiveCalls> = {
  edit: exchange(v.object({ ...named, opId: UuidSchema, edit: v.unknown() }), v.object({ commit: CommitSchema, answer: v.unknown() })),
  read: exchange(
    v.object({ ...named, revision: v.exactOptional(CountSchema), view: v.unknown() }),
    v.object({ revision: CountSchema, answer: v.unknown() }),
  ),
};
