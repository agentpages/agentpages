import type { McpUiCsp } from "@agentpages/protocol";
import { frameOrigin } from "./origin.js";

/** Scheme, host with an optional wildcard, and port. Nothing that could end a directive or a header. */
const SOURCE = /^(?:https?|wss?):\/\/(?<wildcard>\*\.)?(?<host>[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*)(?::\d+)?$/u;

const isWithin = (host: string, domain: string): boolean => `.${host}`.endsWith(`.${domain}`);

/** Whether a page may load from `source`: anywhere but the deployment itself. */
const accepts =
  (deployment: string) =>
  (source: unknown): source is string => {
    const parts = typeof source === "string" ? SOURCE.exec(source)?.groups : undefined;
    if (parts?.host === undefined) return false;
    const named = parts.host.toLowerCase();
    return !isWithin(named, deployment) && !(parts.wildcard !== undefined && isWithin(deployment, named));
  };

/** The sources of a `csp` that the policy of a view leaves out. */
export const droppedSources = (origin: string, csp: McpUiCsp = {}): unknown[] => {
  const accepted = accepts(new URL(origin).hostname);
  return Object.values(csp).flat().filter((source) => !accepted(source));
};

/**
 * The policy of a view, as MCP Apps builds it from the `csp` of its version, and with `blob:` for the files of the page. It
 * may load from the deployment only the frames of other pages. Only the main origin may frame it, and the frame origin of
 * the view that shows it in a frame of its own, `within`.
 *
 * https://modelcontextprotocol.io/seps/1865-mcp-apps-interactive-user-interfaces-for-mcp
 */
export const framePolicy = (origin: string, { csp = {}, within }: { csp?: McpUiCsp | undefined; within?: string | undefined } = {}): string => {
  const accepted = accepts(new URL(origin).hostname);
  const listed = (field: string, otherwise: string[]): string[] => {
    const sources = [csp[field]].flat().filter(accepted);
    return sources.length > 0 ? sources : otherwise;
  };
  const resources = listed("resourceDomains", []);
  return [
    ["default-src", "'none'"],
    ["script-src", "'self'", "'unsafe-inline'", ...resources],
    ["style-src", "'self'", "'unsafe-inline'", ...resources],
    ["img-src", "'self'", "data:", "blob:", ...resources],
    ["font-src", "'self'", ...resources],
    ["media-src", "'self'", "data:", "blob:", ...resources],
    ["connect-src", "'self'", ...listed("connectDomains", [])],
    ["frame-src", frameOrigin(origin, "*"), ...listed("frameDomains", [])],
    ["object-src", "'none'"],
    ["base-uri", ...listed("baseUriDomains", ["'self'"])],
    ["form-action", "'none'"],
    ["frame-ancestors", origin, ...(within === undefined ? [] : [within])],
  ]
    .map((directive) => directive.join(" "))
    .join("; ");
};
