import { TOOL_SCHEMAS, type TypesGuideParams, type TypesGuideResult } from "@agentpages/protocol";
import type { Principal } from "../access/principal.js";
import { type Handler, ok, parsed, query, refuse } from "../pipeline/index.js";
import { teachingOf } from "./guides.js";
import { existingType, type Type } from "./target.js";

const missing = ({ typeId, topics }: Type["info"], topic: string): string =>
  `The type ${typeId} has no topic ${topic}. ${topics.length === 0 ? "It has none." : `It has ${topics.join(", ")}.`}`;

export const typesGuide: Handler<TypesGuideParams, TypesGuideResult, Principal> = query(TOOL_SCHEMAS.types_guide, {
  target: existingType<TypesGuideParams>(),
  run: async ({ params: { typeId, topics }, target: { info } }, tx) => {
    const absent = topics.find((topic) => !info.topics.includes(topic));
    if (absent !== undefined) return refuse({ error: "NotFound", message: missing(info, absent) });
    const { guides } = await teachingOf(tx, typeId);
    return ok(parsed(TOOL_SCHEMAS.types_guide.result, { guides: Object.fromEntries(topics.map((topic) => [topic, guides[topic]])) }));
  },
});
