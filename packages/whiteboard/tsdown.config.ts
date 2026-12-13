import base from "../../tsdown.config.ts";
import { viewConfig } from "../../tsdown.view.ts";

export default [base, { entry: "browser/view.ts", ...viewConfig({ title: "Whiteboard", styles: ["../parts/browser/arrange.css", "browser/view.css"].map((file) => new URL(file, import.meta.url)) }) }];
