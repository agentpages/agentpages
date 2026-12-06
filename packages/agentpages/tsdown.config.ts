import { defineConfig, type UserConfig } from "tsdown";
import base from "../../tsdown.config.ts";

/** One script of the browser, with everything it needs inside. */
const asset = (entry: string): UserConfig => ({
  entry,
  outDir: "dist/assets",
  format: "esm",
  platform: "browser",
  fixedExtension: false,
  dts: false,
  minify: true,
  deps: { alwaysBundle: /./u },
  copy: [{ from: "node_modules/@agentpages/shell/shell.css", to: "dist/assets" }],
});

export default defineConfig([{ ...base, platform: "node" }, asset("browser/shell.ts"), asset("browser/signin.ts")]);
