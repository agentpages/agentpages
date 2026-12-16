import { docType } from "@agentpages/doc";
import { whiteboardType } from "@agentpages/whiteboard";
import type { SeededType } from "../types/seed.js";

const SCRIPTS_ORIGIN = "https://cdn.jsdelivr.net";

/** The types every agent can use, each with the view that was built for it. */
export const typesWith = ({ doc, whiteboard }: { doc: string; whiteboard: string }): readonly SeededType[] => [docType(doc, { scriptsOrigin: SCRIPTS_ORIGIN }), whiteboardType(whiteboard)];
