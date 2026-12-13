import type { Store } from "@agentpages/server";
import { namespaced } from "../auth/authenticator.js";
import { frameSites } from "../frame/site.js";
import { ticketsUnder } from "../frame/ticket.js";
import { elsewhere, type Site } from "../http/site.js";
import { mainSite } from "../main/site.js";
import { openingIn } from "../open/page.js";
import { passesUnder } from "../render/pass.js";
import type { Options } from "./options.js";

/** What the origin of a request serves: the main origin, the origin of a page, or nothing. */
export const sitesOf = ({ origin, key, authenticator, clock, assets }: Options, store: Store): ((request: Request) => Site) => {
  const now = (): number => clock.now();
  const context = { origin, store, tickets: ticketsUnder(key), now, openPage: openingIn(store) };
  const main = mainSite({ ...context, assets, passes: passesUnder({ secret: key, now }), authenticator: namespaced(authenticator) });
  const frameAt = frameSites(context);
  return (request) => {
    const requested = new URL(request.url);
    return requested.origin === origin ? main : (frameAt(requested) ?? elsewhere(origin));
  };
};
