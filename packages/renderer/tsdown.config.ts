import { defineConfig, type UserConfig } from "tsdown";
import base from "../../tsdown.config.ts";

const node: UserConfig = { ...base, platform: "node" };

export default defineConfig([
  node,
  { ...node, entry: ["browser/chromium.ts", "browser/worker.ts"], clean: false, deps: { neverBundle: ["@agentpages/renderer"] } },
]);
