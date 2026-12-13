import * as v from "valibot";
import { CountSchema, IdSchema, JsonObjectSchema, NameSchema, type Raw } from "../common/schemas.js";
import { sealed } from "../common/seal.js";
import type { Schema } from "../common/validate.js";
import type { Here, PresenceOthersParams, PresenceSetParams, Present } from "./types.js";

const PresentSchema: Raw<Present> = v.object({ key: IdSchema, name: NameSchema, data: JsonObjectSchema });

export const HereSchema: Raw<Here> = v.object({ mark: v.string(), others: v.array(PresentSchema), isSet: v.boolean(), nextMs: CountSchema });

export const PresenceSetSchema: Schema<PresenceSetParams> = sealed(v.object({ data: JsonObjectSchema }));

export const PresenceOthersSchema: Schema<PresenceOthersParams> = sealed(v.object({ others: v.array(PresentSchema) }));
