import * as v from "valibot";
import { described, type Raw } from "../common/schemas.js";

/** The form of one op: its fields, and the `op` that tells it from the others. */
interface OpForm {
  readonly entries: v.ObjectEntries & { readonly op: { readonly literal: string } };
}

type Field = readonly [name: string, schema: Raw<unknown>];

const fieldsOf = ({ entries }: OpForm): Field[] => Object.entries(entries).filter(([name]) => name !== "op");

const marked = ([name, schema]: Field): string => (schema.type === "exact_optional" ? `${name}?` : name);

/** An op and the fields it takes, such as `delete: target, force?`. */
const signature = (form: OpForm): string => `${form.entries.op.literal}: ${fieldsOf(form).map(marked).join(", ")}`;

/**
 * Ops as the list of tools shows them: in place of a form for each op, one object with every field once, whose `op`
 * says which fields go with it. A field of several ops is listed as the last of them takes it, so that one takes the most.
 */
export const listedOps = (forms: readonly OpForm[]): Raw<unknown[]> => {
  const op = v.picklist(forms.map(({ entries }) => entries.op.literal));
  const fields = Object.fromEntries(forms.flatMap(fieldsOf).map(([name, schema]) => [name, v.exactOptional(schema)]));
  return v.pipe(v.array(v.strictObject({ op: described(op, `The fields of each: ${forms.map(signature).join("; ")}.`), ...fields })), v.minLength(1));
};
