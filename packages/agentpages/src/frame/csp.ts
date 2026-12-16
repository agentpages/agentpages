import { type McpUiCsp, SOURCE_PATTERN } from "@agentpages/protocol";
import { frameOrigin } from "./origin.js";

const isWithin = (host: string, domain: string): boolean => `.${host}`.endsWith(`.${domain}`);

const SOURCES = new RegExp(SOURCE_PATTERN, "gu");

/** Whether a page may load from a source: anywhere but the deployment itself. */
const accepts =
  (deployment: string) =>
  ([, wildcard, host]: RegExpExecArray): boolean => {
    const named = String(host).toLowerCase();
    return !isWithin(named, deployment) && !(wildcard !== undefined && isWithin(deployment, named));
  };

/** The sources of a `csp` that the policy of a view leaves out. */
export const droppedSources = (origin: string, { resourceDomains, connectDomains, frameDomains, baseUriDomains }: McpUiCsp = {}): string[] => {
  const accepted = accepts(new URL(origin).hostname);
  const kept = (source: string): boolean => {
    const [match] = Array.from(source.matchAll(SOURCES));
    return match !== undefined && match[0] === source && accepted(match);
  };
  return [resourceDomains, connectDomains, frameDomains, baseUriDomains].flat().filter((source) => source !== undefined).filter((source) => !kept(source));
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
  const listed = (field: keyof McpUiCsp, otherwise: string[]): string[] => {
    const sources = csp[field]?.flatMap((source) => Array.from(source.matchAll(SOURCES)).filter(accepted).map(([text]) => text)) ?? [];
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
