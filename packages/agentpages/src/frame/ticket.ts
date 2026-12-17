import type { PageInfo } from "@agentpages/protocol";
import type { Visitor } from "@agentpages/server";
import * as v from "valibot";
import { type Seals, sealsOf } from "../auth/seal.js";
import { frameOrigin, pageOfOrigin } from "./origin.js";

/** What lets the frame of a page load: the link and the viewer it loads for. */
interface Ticket {
  url: string;
  visitor: Visitor;
  /** The version the frame shows. */
  version: number;
  /** When it ends, in milliseconds since the Unix epoch. */
  exp: number;
  /** The frame origin of the view whose frame this page is in, which may frame it too. */
  within?: string;
}

/** The tickets for the frames of pages. */
export type Tickets = Seals<Ticket>;

const TicketSchema: v.GenericSchema<unknown, Ticket> = v.object({
  url: v.string(),
  visitor: v.variant("kind", [
    v.object({ kind: v.literal("viewer"), subject: v.string(), name: v.exactOptional(v.string()) }),
    v.object({ kind: v.literal("anonymous") }),
    v.object({ kind: v.literal("render"), pageId: v.string() }),
  ]),
  version: v.number(),
  exp: v.number(),
  within: v.exactOptional(v.string()),
});

export const ticketsUnder = (secret: string): Tickets => sealsOf({ secret, purpose: "ticket", schema: TicketSchema });

const TICKET_MS = 60_000;

export interface Addressing {
  origin: string;
  tickets: Tickets;
  now: () => number;
}

interface Admitted extends Pick<Ticket, "url" | "visitor"> {
  page: PageInfo;
  /** The frame origin that a view says it is at, when it shows this page in a frame. */
  within?: string | undefined;
}

/** The frame origin of the page that a view is of, or nothing when no page has the origin it says. */
const framerOf = (origin: string, within: string | undefined): Pick<Ticket, "within"> => {
  const text = String(within);
  const parent = URL.canParse(text) ? pageOfOrigin(origin, new URL(text)) : undefined;
  return parent === undefined ? {} : { within: frameOrigin(origin, parent) };
};

/** Where a frame opens the view of a page for a viewer who may read it, for the next minute. The ticket is after the `#`. */
export const frameSrc = ({ origin, tickets, now }: Addressing, { page, url, visitor, within }: Admitted): string =>
  `${frameOrigin(origin, page.pageId)}/frame#${tickets.seal(page.pageId, { url, visitor, version: page.version, exp: now() + TICKET_MS, ...framerOf(origin, within) })}`;
