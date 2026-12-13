import base from "../../tsdown.config.ts";
import { viewConfig } from "../../tsdown.view.ts";

export default [base, { entry: "browser/view.ts", ...viewConfig({ title: "Whiteboard", styles: [new URL("browser/view.css", import.meta.url)] }) }];
