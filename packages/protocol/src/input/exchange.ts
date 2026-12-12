import * as v from "valibot";
import type { Raw } from "../common/schemas.js";
import { schemaOf } from "../common/seal.js";
import type { Schema } from "../common/validate.js";
import { mistakesOf } from "./mistakes.js";

/**
 * The public form of the schema of a tool's input. It refuses a field it does not know, and its issues say all that is
 * wrong, each in words that tell how to put it right.
 */
const strictly = <T>(raw: Raw<T>): Schema<T> =>
  schemaOf((input) => {
    const [first, ...rest] = mistakesOf(raw, input);
    return first === undefined ? { value: v.parse(raw, input) } : { issues: [first, ...rest] };
  });

/** The schemas of a tool, from that of its input and that of its result. */
export const toolExchange = <Params, Result>(params: Raw<Params>, result: Schema<Result>): { readonly params: Schema<Params>; readonly result: Schema<Result> } => ({
  params: strictly(params),
  result,
});
