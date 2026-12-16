import * as v from "valibot";
import { VERSION_PATTERN } from "../common/patterns.js";
import { CountSchema, EmptySchema, type Raw } from "../common/schemas.js";
import { sealed } from "../common/seal.js";
import type { Schema } from "../common/validate.js";
import type { HostCapability } from "../bridge/types.js";
import type { Capability, ViewerAccess } from "./types.js";

const hostEntries = {
  version: v.pipe(v.string(), v.regex(VERSION_PATTERN)),
  limits: v.object({
    requestTimeoutMs: CountSchema,
    maxWaitMs: CountSchema,
    syncIntervalMs: CountSchema,
    maxHtmlBytes: CountSchema,
    maxSchemaBytes: CountSchema,
    opRetentionSeconds: CountSchema,
    commitRetentionSeconds: CountSchema,
    maxThreadEntries: CountSchema,
    maxRequestBytes: CountSchema,
  }),
  state: v.exactOptional(
    v.object({
      maxDocumentBytes: CountSchema,
      maxUpdateBytes: CountSchema,
      maxLiveBytes: CountSchema,
      maxOpsPerCommit: CountSchema,
      liveChanges: v.boolean(),
      models: v.array(v.string()),
    }),
  ),
  identity: v.exactOptional(EmptySchema),
  files: v.exactOptional(v.object({ maxFileBytes: CountSchema })),
  frames: v.exactOptional(EmptySchema),
  presence: v.exactOptional(v.object({ maxDataBytes: CountSchema, maxViews: CountSchema })),
};

export const ViewerAccessSchema: Raw<ViewerAccess> = v.picklist(["read", "write"]);

/** What a host advertises: a capability whose `render`, if it came with one, is left out. */
export const HostCapabilitySchema: Raw<HostCapability> = v.object({ ...hostEntries, access: ViewerAccessSchema });

export const CapabilitySchema: Schema<Capability> = sealed(
  v.object({
    ...hostEntries,
    render: v.exactOptional(
      v.object({
        maxWidth: CountSchema,
        maxHeight: CountSchema,
        settleTimeoutMs: CountSchema,
      }),
    ),
  }),
);
