import { insteadOf, TOOL_SCHEMAS, type TypesGuideParams, type TypesGuideResult } from "@agentpages/protocol";
import type { Principal } from "../access/principal.js";
import { type Handler, ok, parsed, query, refuse } from "../pipeline/index.js";
import { teachingOf } from "./guides.js";
import { existingType } from "./target.js";

export const typesGuide: Handler<TypesGuideParams, TypesGuideResult, Principal> = query(TOOL_SCHEMAS.types_guide, {
  target: existingType<TypesGuideParams>(),
  run: async ({ params: { typeId, topics }, target: { info } }, tx) => {
    const absent = topics.filter((topic) => !info.topics.includes(topic));
    if (absent.length > 0) {
      const told = absent.map((topic) => `The type ${typeId} has no topic ${topic}. ${insteadOf(topic, info.topics)}`);
      return refuse({ error: "NotFound", message: told.join("\n") });
    }
    const { guides } = await teachingOf(tx, typeId);
    return ok(parsed(TOOL_SCHEMAS.types_guide.result, { guides: Object.fromEntries(topics.map((topic) => [topic, guides[topic]])) }));
  },
});
