import { readFileSync } from "node:fs";
import type { Rolldown, UserConfig } from "tsdown";

interface View {
  title: string;
  /** Where its CSS is, in the order that it applies in. */
  styles: URL[];
}

const page = ({ title, styles }: View, script: string): string => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>${styles.map((file) => readFileSync(file, "utf8")).join("")}</style>
<body>
<script type="module">${script.replaceAll("</script", String.raw`<\/script`)}</script>
</body>
</html>
`;

/** Puts the script and the styles of a view into one HTML file. */
const inline = (view: View): Rolldown.Plugin => ({
  name: "inline",
  generateBundle: {
    order: "post",
    handler(_options, bundle) {
      const script = Object.values(bundle).find(({ fileName }) => fileName === "view.js");
      if (script?.type !== "chunk") throw new Error("The view has no script.");
      delete bundle["view.js"];
      this.emitFile({ type: "asset", fileName: "view.html", source: page(view, script.code) });
    },
  },
});

/** Builds the `view.ts` of a type, with all that it needs, into `dist/view.html`. */
export const viewConfig = (view: View): UserConfig => ({
  format: "esm",
  platform: "browser",
  fixedExtension: false,
  dts: false,
  clean: false,
  minify: true,
  deps: { alwaysBundle: /./u },
  plugins: [inline(view)],
});
