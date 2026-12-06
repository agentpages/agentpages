import { readFileSync } from "node:fs";
import type { Assets } from "../main/documents.js";
import { attempt } from "./attempt.js";

/** The browser code the build put into a folder. */
export const readAssets = (folder: URL): Assets => {
  const read = (name: string): string => String(readFileSync(new URL(name, folder)));
  return attempt("The browser code is not built", () => ({ shellJs: read("shell.js"), shellCss: read("shell.css"), signinJs: read("signin.js") }));
};
