import { UUID_PATTERN } from "@agentpages/protocol";

/** The origin only this page is served from. */
export const frameOrigin = (origin: string, pageId: string): string => origin.replace("://", `://${pageId}.`);

/** The page whose frame origin this is. Nothing when it is the frame origin of no page. */
export const pageOfOrigin = (origin: string, requested: URL): string | undefined => {
  const [pageId = ""] = requested.hostname.split(".");
  return UUID_PATTERN.test(pageId) && frameOrigin(origin, pageId) === requested.origin ? pageId : undefined;
};

const ANY_PAGE = "00000000-0000-4000-8000-000000000000";

/** `origin`, once it is known to be one that pages can have subdomains of. */
export const exactOrigin = (origin: string): string => {
  if (!URL.canParse(frameOrigin(origin, ANY_PAGE)) || new URL(origin).origin !== origin) {
    throw new TypeError("origin must be a scheme, a host name and a port, such as http://localhost:4747.");
  }
  return origin;
};
