import * as v from "valibot";
import { IdSchema } from "../common/schemas.js";
import { sealed } from "../common/seal.js";
import type { Schema } from "../common/validate.js";
import { LookSchema, OpsSchema } from "./schemas.js";
import type { BoardAsk, BoardLook } from "./tools.js";

/** What the model `BOARD` takes as an edit. */
export const BoardAskSchema: Schema<BoardAsk> = sealed(v.object({ ops: OpsSchema, files: v.array(IdSchema) }));

/** What the model `BOARD` takes as a view. */
export const BoardLookSchema: Schema<BoardLook> = sealed(LookSchema);
