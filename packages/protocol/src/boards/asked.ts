import * as v from "valibot";
import { closed, IdSchema } from "../common/schemas.js";
import { sealed } from "../common/seal.js";
import type { Schema } from "../common/validate.js";
import { OpsSchema, SHOWN } from "./schemas.js";
import type { BoardAsk, BoardLook } from "./tools.js";

/** What the model `BOARD` takes as an edit. */
export const BoardAskSchema: Schema<BoardAsk> = sealed(v.object({ ops: OpsSchema, files: v.array(IdSchema) }));

/** What the model `BOARD` takes as a view. */
export const BoardLookSchema: Schema<BoardLook> = sealed(v.variant("kind", [...SHOWN, closed({ kind: v.literal("since"), was: v.array(v.instance(Uint8Array)) })]));
