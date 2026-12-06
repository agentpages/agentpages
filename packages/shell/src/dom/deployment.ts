import { type Capability, CapabilitySchema, validate } from "@agentpages/protocol";
import { isRecord } from "../records.js";

/** The capability the server wrote into the element `deployment`. */
export const readCapability = (document: Document): Capability => {
  const deployment: unknown = JSON.parse(document.querySelector("#deployment")?.textContent ?? "null");
  const read = validate(CapabilitySchema, isRecord(deployment) ? deployment.capability : undefined);
  if (!read.ok) throw new TypeError("The element `deployment` holds no capability.");
  return read.value;
};
