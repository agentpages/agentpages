import { type McpUiCsp, SOURCE_PATTERN } from "@agentpages/protocol";

const isWithin = (host: string, domain: string): boolean => `.${host}`.endsWith(`.${domain}`);

/** Whether a page may load from `source`: anywhere but the deployment itself. */
const accepts =
  (deployment: string) =>
  (source: string): boolean => {
    const parts = SOURCE_PATTERN.exec(source)?.groups;
    if (parts?.host === undefined) return false;
    const named = parts.host.toLowerCase();
    return !isWithin(named, deployment) && !(parts.wildcard !== undefined && isWithin(deployment, named));
  };

/**
 * The policy of a view, as MCP Apps builds it from the `csp` of its version, and with `blob:` for the files of the page. Only the main origin may frame it, and
 * it may not load from the deployment.
 *
 * https://modelcontextprotocol.io/seps/1865-mcp-apps-interactive-user-interfaces-for-mcp
 */
export const framePolicy = (origin: string, csp: McpUiCsp = {}): string => {
  const accepted = accepts(new URL(origin).hostname);
  const listed = (field: keyof McpUiCsp, otherwise: string[]): string[] => {
    const sources = (csp[field] ?? []).filter(accepted);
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
    ["frame-src", ...listed("frameDomains", ["'none'"])],
    ["object-src", "'none'"],
    ["base-uri", ...listed("baseUriDomains", ["'self'"])],
    ["form-action", "'none'"],
    ["frame-ancestors", origin],
  ]
    .map((directive) => directive.join(" "))
    .join("; ");
};
