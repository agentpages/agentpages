import { OpenLinkParamsSchema, validate } from "@agentpages/protocol";

const SCHEMES: ReadonlySet<string> = new Set(["https:", "http:", "mailto:"]);

/** The address in the params of `ui/open-link`, as a browser writes it. Nothing when it is not one to open (EXT-9). */
export const addressIn = (params: unknown): string | undefined => {
  const read = validate(OpenLinkParamsSchema, params);
  if (!read.ok || !URL.canParse(read.value.url)) return undefined;
  const { href, protocol, username, password } = new URL(read.value.url);
  return SCHEMES.has(protocol) && username === "" && password === "" ? href : undefined;
};
