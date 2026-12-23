import * as v from "valibot";
import { COMMENTS_ENTRIES, SENDING, ThreadSchema, ThreadsSchema } from "../comments/schemas.js";
import { CountSchema, EmptySchema, JsonObjectSchema, NoArraySchema, type Raw, UuidSchema } from "../common/schemas.js";
import { exchange } from "../common/seal.js";
import type { ExchangeSchemas } from "../common/validate.js";
import { ViewerAccessSchema } from "../extension/schemas.js";
import { PageInfoSchema } from "../pages/schemas.js";
import { TypeContentSchema, TypeInfoRaw } from "../types/schemas.js";
import { HeadsResultSchema, HeadsSchema, HereParamsSchema } from "./heads.js";
import type { HostOperations, Presented } from "./operations.js";

const PresentedSchema: Raw<Presented> = v.object({ url: v.string() });

/** The params of an operation with the link the viewer presented, as one object. */
const presented = <Entries extends v.ObjectEntries>(
  entries: Entries,
): v.ObjectSchema<Entries & { url: Raw<string> }, undefined> => v.object({ ...entries, url: v.string() });

export const HOST_OPERATION_SCHEMAS: ExchangeSchemas<HostOperations> = {
  pages_open: exchange(
    PresentedSchema,
    v.object({ page: PageInfoSchema, view: TypeContentSchema, type: v.exactOptional(TypeInfoRaw), viewerAccess: ViewerAccessSchema }),
  ),
  pages_heads: exchange(presented({ after: v.exactOptional(HeadsSchema), waitMs: v.exactOptional(CountSchema), here: v.exactOptional(HereParamsSchema) }), HeadsResultSchema),
  presence_set: exchange(presented({ viewId: UuidSchema, data: JsonObjectSchema }), EmptySchema),
  comments_start: exchange(presented({ ...COMMENTS_ENTRIES.comments_start, ...SENDING }), ThreadSchema),
  comments_reply: exchange(presented({ ...COMMENTS_ENTRIES.comments_reply, ...SENDING }), ThreadSchema),
  comments_list: exchange(v.pipe(NoArraySchema, presented(COMMENTS_ENTRIES.comments_list)), ThreadsSchema),
  comments_resolve: exchange(presented(COMMENTS_ENTRIES.comments_resolve), ThreadSchema),
  comments_reopen: exchange(presented(COMMENTS_ENTRIES.comments_reopen), ThreadSchema),
  comments_react: exchange(presented(COMMENTS_ENTRIES.comments_react), ThreadSchema),
};
