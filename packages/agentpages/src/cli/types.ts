import { docType } from "@agentpages/doc";
import type { SeededType } from "../types/seed.js";

/** The types every agent can use, the document with the view that was built for it. */
export const typesWith = (docView: string): readonly SeededType[] => [docType(docView)];
