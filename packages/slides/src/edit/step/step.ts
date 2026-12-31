import type { ThingOp } from "@agentpages/deck";
import type { Contents } from "../../words/words.js";

/** What a command does to the slide on the stage. */
export interface SlideStep {
  ops: readonly ThingOp[];
  /** What the elements hold that it makes. */
  contents?: Contents;
  /** What is selected after it. */
  selects: readonly string[];
}
