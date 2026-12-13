import { faultMessage, type PropertyFault, type PropertyWrite } from "../properties/check.js";
import { EditRefused } from "./refusal.js";

/** Properties to write: of a thing, or of a root that holds single values. */
interface Assignment {
  id: string | null;
  set: Record<string, unknown>;
  fault: (write: PropertyWrite) => PropertyFault | undefined;
}

/** What is wrong with setting a property, where null removes it, whatever it is. */
const faultOf = ({ fault }: Assignment, [name, value]: PropertyWrite): PropertyFault | undefined => {
  const found = fault([name, value]);
  const isValue = found?.code === "style_value" || found?.code === "attribute_value";
  return value === null && isValue ? undefined : found;
};

/** Sets properties, each to what it may be, and removes those that are set to null. */
export const assign = (entries: Map<string, unknown>, assignment: Assignment): void => {
  const { id, set } = assignment;
  for (const [name, value] of Object.entries(set)) {
    const key = id === null ? name : `${id}/${name}`;
    const wrong = faultOf(assignment, [name, value]);
    if (wrong !== undefined) throw new EditRefused(wrong.code, `${id === null ? "" : `${id}: `}${faultMessage(wrong)}`);
    if (value === null) entries.delete(key);
    else entries.set(key, value);
  }
};
