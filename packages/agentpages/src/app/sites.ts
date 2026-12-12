import type { Store } from "@agentpages/server";
import { namespaced } from "../auth/authenticator.js";
import { tokenAuthenticator } from "../auth/token.js";
import { frameSites } from "../frame/site.js";
import { ticketsUnder } from "../frame/ticket.js";
import { ELSEWHERE, type Site } from "../http/site.js";
import { mainSite } from "../main/site.js";
import { openingIn } from "../open/page.js";
import { passesUnder } from "../render/pass.js";
import type { Options } from "./options.js";

/** What the origin of a request serves: the main origin, the origin of a page, or nothing. */
export const sitesOf = ({ origin, secrets, clock, assets }: Options, store: Store): ((request: Request) => Site) => {
  const now = (): number => clock.now();
  const context = { origin, store, tickets: ticketsUnder(secrets.key), now, openPage: openingIn(store) };
  const main = mainSite({ ...context, assets, passes: passesUnder({ secret: secrets.key, now }), authenticator: namespaced(tokenAuthenticator(secrets)) });
  const frameAt = frameSites(context);
  return (request) => {
    const requested = new URL(request.url);
    return requested.origin === origin ? main : (frameAt(requested) ?? ELSEWHERE);
  };
};
