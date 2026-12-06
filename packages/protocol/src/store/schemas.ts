import * as v from "valibot";
import type { Raw } from "../common/schemas.js";
import { sealed } from "../common/seal.js";
import type { Schema } from "../common/validate.js";
import { FailureRaw } from "../errors/schemas.js";
import { METHOD_NOT_FOUND } from "../jsonrpc/constants.js";
import type { Answer } from "./types.js";

const AnswerRaw: Raw<Answer> = v.variant("kind", [
  v.object({ kind: v.literal("result"), result: v.unknown() }),
  v.object({ kind: v.literal("failure"), failure: FailureRaw }),
  v.object({ kind: v.literal("unknown-method"), code: v.literal(METHOD_NOT_FOUND) }),
]);

export const AnswerSchema: Schema<Answer> = sealed(AnswerRaw);
