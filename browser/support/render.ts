import { type Diagnostic, type RenderResult, TOOL_SCHEMAS, validate } from "@agentpages/protocol";
import type { Client } from "@modelcontextprotocol/client";
import { randomUUID } from "node:crypto";
import { agentAt, type Deployment } from "../../tests/support/agent.ts";
import { isObject } from "../../tests/support/json.ts";

export interface Rendered {
  /** The result, when there is one. */
  result: RenderResult | undefined;
  /** The error, when there is one. */
  error: unknown;
  /** The PNG. */
  png: Buffer;
  /** What the page wrote as an error, or threw. */
  said: string[];
  failed: Extract<Diagnostic, { kind: "request-failed" }>[];
}

export interface Photographer {
  /** Publishes a page of this html, and resolves with its id. */
  publish: (html: string, csp?: object) => Promise<string>;
  render: (pageId: string, chosen?: object) => Promise<Rendered>;
}

const rendered = ({ structuredContent, content }: Awaited<ReturnType<Client["callTool"]>>): Rendered => {
  const read = validate(TOOL_SCHEMAS.pages_render.result, structuredContent);
  const result = read.ok ? read.value : undefined;
  const diagnostics = result?.diagnostics ?? [];
  const pictures = content.flatMap((block) => (block.type === "image" && block.mimeType === "image/png" ? [block.data] : []));
  return {
    result,
    error: isObject(structuredContent) ? structuredContent.error : undefined,
    png: Buffer.from(pictures.join(""), "base64"),
    said: diagnostics.flatMap((one) => (one.kind === "script-error" ? [one.message] : [])),
    failed: diagnostics.filter((one) => one.kind === "request-failed"),
  };
};

/** The agent of a deployment's user, who looks at its pages. */
export const photographerOn = async (deployment: Deployment): Promise<Photographer> => {
  const agent = await agentAt(deployment);
  return {
    publish: async (html, csp = {}) => {
      const pageId = randomUUID();
      const content = { kind: "html", html: `<!doctype html>${html}`, csp };
      await agent.callTool({ name: "pages_publish", arguments: { opId: randomUUID(), pageId, baseVersion: 0, title: "Page", content } });
      return pageId;
    },
    render: async (pageId, chosen = {}) => rendered(await agent.callTool({ name: "pages_render", arguments: { pageId, ...chosen } })),
  };
};

/** The width and the height that a PNG says it has. */
export const sizeOf = (png: Buffer): number[] => [png.readUInt32BE(16), png.readUInt32BE(20)];
