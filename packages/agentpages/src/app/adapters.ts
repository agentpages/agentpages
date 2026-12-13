import { proseModel } from "@agentpages/prose";
import { browserTimers, PROSE } from "@agentpages/protocol";
import { ajvSchemaCompiler, type Ports } from "@agentpages/server";
import { IDS } from "./ids.js";

/** What the Store of every server is made with, whatever its options. */
export const ADAPTERS: Pick<Ports, "compiler" | "ids" | "models" | "timers"> = {
  compiler: ajvSchemaCompiler,
  ids: IDS,
  models: new Map([[PROSE, proseModel]]),
  timers: browserTimers,
};
