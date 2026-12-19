import { readFileSync } from "node:fs";
import type { Options } from "../app/options.js";
import { attempt } from "./attempt.js";
import { typesWith } from "./types.js";

/** The browser code the build put into a folder: that of the shell, and that of the types. */
export const readAssets = (folder: URL): Pick<Options, "assets" | "types"> => {
  const read = (name: string): string => String(readFileSync(new URL(name, folder)));
  return attempt("The browser code is not built", () => ({
    assets: { shellJs: read("shell.js"), shellCss: read("shell.css"), signinJs: read("signin.js"), renderJs: read("render.js") },
    types: typesWith({ doc: read("doc.html"), slides: read("slides.html"), whiteboard: read("whiteboard.html") }),
  }));
};
