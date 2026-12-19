import { docType } from "@agentpages/doc";
import { slidesType } from "@agentpages/slides";
import { whiteboardType } from "@agentpages/whiteboard";
import type { SeededType } from "../types/seed.js";

const SCRIPTS_ORIGIN = "https://cdn.jsdelivr.net";

/** The types every agent can use, each with the view that was built for it. */
export const typesWith = ({ doc, slides, whiteboard }: { doc: string; slides: string; whiteboard: string }): readonly SeededType[] => [docType(doc, { scriptsOrigin: SCRIPTS_ORIGIN }), slidesType(slides), whiteboardType(whiteboard)];
