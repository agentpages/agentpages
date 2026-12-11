import { defineConfig, type UserConfig } from "tsdown";
import base from "../../tsdown.config.ts";

/** A script of the browser, with everything it needs inside. */
const asset: UserConfig = {
  outDir: "dist/assets",
  format: "esm",
  platform: "browser",
  fixedExtension: false,
  dts: false,
  minify: true,
  deps: { alwaysBundle: /./u },
  copy: [
    { from: "node_modules/@agentpages/shell/shell.css", to: "dist/assets" },
    { from: "node_modules/@agentpages/doc/dist/view.html", to: "dist/assets" },
  ],
};

export default defineConfig([
  { ...base, platform: "node" },
  { ...asset, entry: "browser/shell.ts" },
  { ...asset, entry: "browser/signin.ts" },
  { ...asset, entry: "browser/render.ts" },
]);
