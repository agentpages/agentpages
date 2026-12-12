import { type Capability, CapabilitySchema, validate } from "@agentpages/protocol";
import { isRecord } from "../records.js";

/** What the server wrote into the element `deployment`. */
interface Deployment {
  capability: Capability;
  /** All of it. */
  held: Record<string, unknown>;
}

export const readDeployment = (document: Document): Deployment => {
  const deployment: unknown = JSON.parse(document.querySelector("#deployment")?.textContent ?? "null");
  const held = isRecord(deployment) ? deployment : {};
  const read = validate(CapabilitySchema, held.capability);
  if (!read.ok) throw new TypeError("The element `deployment` holds no capability.");
  return { capability: read.value, held };
};
