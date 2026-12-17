import { readFileSync } from "node:fs";
import { defineConfig, type Rolldown, type UserConfig } from "tsdown";
import base from "../../tsdown.config.ts";

const styles = ["view", "menus", "tables", "beside", "visuals"].map((name) => readFileSync(new URL(`browser/${name}.css`, import.meta.url), "utf8")).join("\n");

const page = (script: string): string => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Document</title>
<style>${styles}</style>
<body>
<script type="module">${script.replaceAll("</script", String.raw`<\/script`)}</script>
</body>
</html>
`;

/** Puts the script and the styles of the view into one HTML file. */
const inline: Rolldown.Plugin = {
  name: "inline",
  generateBundle: {
    order: "post",
    handler(_options, bundle) {
      const script = bundle["view.js"];
      if (script?.type !== "chunk") throw new Error("The view has no script.");
      delete bundle["view.js"];
      this.emitFile({ type: "asset", fileName: "view.html", source: page(script.code) });
    },
  },
};

const view: UserConfig = {
  entry: "browser/view.ts",
  format: "esm",
  platform: "browser",
  fixedExtension: false,
  dts: false,
  clean: false,
  minify: true,
  deps: { alwaysBundle: /./u },
  plugins: [inline],
};

export default defineConfig([{ ...base }, view]);
