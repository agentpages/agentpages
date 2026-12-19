import { fromBase64, TOOL_SCHEMAS, validate } from "@agentpages/protocol";
import { randomUUID } from "node:crypto";
import { agentAt, type Deployment } from "../../tests/support/agent.ts";
import { isObject } from "../../tests/support/json.ts";

/** A PDF that an agent exported, with what it lacks. */
export interface Printed {
  bytes: Uint8Array;
  losses: string[];
}

/** The PDF of a page that an agent exports, of a part when one is named, or the error of the export. */
export const printedOf = async (deployment: Deployment, { pageId, part }: { pageId: string; part?: string }): Promise<Printed | { error: unknown; message: unknown }> => {
  const agent = await agentAt(deployment);
  const fileId = `pdf-${randomUUID().slice(0, 8)}`;
  const asked = { opId: randomUUID(), pageId, fileId, name: "Deck.pdf", format: "pdf", ...(part !== undefined && { part }) };
  const { structuredContent } = await agent.callTool({ name: "pages_export", arguments: asked });
  const exported = validate(TOOL_SCHEMAS.pages_export.result, structuredContent);
  if (!exported.ok) return isObject(structuredContent) ? { error: structuredContent.error, message: structuredContent.message } : { error: undefined, message: undefined };
  const { structuredContent: got } = await agent.callTool({ name: "files_get", arguments: { pageId, id: fileId } });
  const file = validate(TOOL_SCHEMAS.files_get.result, got);
  if (!file.ok) throw new Error(`files_get failed: ${JSON.stringify(got)}`);
  return { bytes: fromBase64(file.value.blob), losses: exported.value.losses };
};
