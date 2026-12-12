import { UUID_PATTERN } from "@agentpages/protocol";
import { IDS } from "../app/ids.js";

/** The origin only this page is served from. Every page is under that of `*`. */
export const frameOrigin = (origin: string, pageId: string): string => origin.replace("://", `://${pageId}.`);

/** The page whose frame origin this is. Nothing when it is the frame origin of no page. */
export const pageOfOrigin = (origin: string, requested: URL): string | undefined => {
  const pageId = requested.hostname.replace(/\..*/u, "");
  return UUID_PATTERN.test(pageId) && frameOrigin(origin, pageId) === requested.origin ? pageId : undefined;
};

/**
 * Whether a browser gives the pages of an origin what they need, such as `crypto.randomUUID`.
 *
 * https://w3c.github.io/webappsec-secure-contexts/#is-origin-trustworthy
 */
const isSecure = (origin: string): boolean => /^(?:https:|http:\/\/(?:[^/]+\.)?localhost(?::|$))/u.test(origin);

/** `origin`, once it is known to be one that pages can have subdomains of. */
export const exactOrigin = (origin: string): string => {
  if (!isSecure(origin) || !URL.canParse(frameOrigin(origin, IDS.id())) || new URL(origin).origin !== origin) {
    throw new TypeError(`origin must be https:// and a host name, with nothing after it but a port, such as https://pages.example, not '${origin}'. Only localhost may be http://.`);
  }
  return origin;
};
