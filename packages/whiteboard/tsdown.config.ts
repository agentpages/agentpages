import { readFileSync } from "node:fs";
import { defineConfig } from "tsdown";
import base from "../../tsdown.config.ts";
import { viewConfig } from "../../tsdown.view.ts";

const styles = readFileSync(new URL("browser/view.css", import.meta.url), "utf8");

export default defineConfig([{ ...base }, { entry: "browser/view.ts", ...viewConfig({ title: "Whiteboard", styles }) }]);
