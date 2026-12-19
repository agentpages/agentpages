import { defineConfig, type UserConfig } from "tsdown";
import base from "../../tsdown.config.ts";

const copy = [
  { from: "node_modules/@agentpages/shell/shell.css", to: "dist/assets" },
  { from: "node_modules/@agentpages/doc/dist/view.html", to: "dist/assets", rename: "doc.html" },
  { from: "node_modules/@agentpages/slides/dist/view.html", to: "dist/assets", rename: "slides.html" },
  { from: "node_modules/@agentpages/whiteboard/dist/view.html", to: "dist/assets", rename: "whiteboard.html" },
];

/** A script of the browser, with everything it needs inside. */
const asset: UserConfig = {
  outDir: "dist/assets",
  format: "esm",
  platform: "browser",
  fixedExtension: false,
  clean: false,
  dts: false,
  minify: true,
  deps: { alwaysBundle: /./u },
};

export default defineConfig([
  { ...base, platform: "node", copy },
  { ...asset, entry: "browser/shell.ts" },
  { ...asset, entry: "browser/signin.ts" },
  { ...asset, entry: "browser/render.ts" },
]);
