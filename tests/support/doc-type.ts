import { docType } from "@agentpages/doc";
import { SCRIPTS_ORIGIN } from "./bridge.ts";

/** What publishes documents whose pages show `html`. */
export const docTypeOf = (html: string): ReturnType<typeof docType> => docType(html, { scriptsOrigin: SCRIPTS_ORIGIN });

/** What the command publishes for the same. */
export const docTypeOfCommand = (html: string): ReturnType<typeof docType> => docType(html, { scriptsOrigin: "https://cdn.jsdelivr.net" });
