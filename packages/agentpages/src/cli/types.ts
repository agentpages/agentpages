import { docType } from "@agentpages/doc";
import { slidesType } from "@agentpages/slides";
import type { SeededType } from "../types/seed.js";

/** The types every agent can use, each with the view that was built for it. */
export const typesWith = ({ doc, slides }: { doc: string; slides: string }): readonly SeededType[] => [docType(doc), slidesType(slides)];
