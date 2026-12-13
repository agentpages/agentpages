import type { LiveRefusal } from "@agentpages/protocol";

/** What cannot be done, and why. */
export class Refused extends Error {
  readonly refusal: LiveRefusal;

  constructor(refusal: LiveRefusal) {
    super(refusal.message);
    this.refusal = refusal;
  }
}
