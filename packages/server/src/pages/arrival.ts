import { NEED } from "../access/permits.js";
import type { Principal } from "../access/principal.js";
import { rememberedBy } from "./keys.js";
import type { Page } from "./records.js";
import type { FindTarget, Handler, Remembered } from "../pipeline/index.js";
import type { Arrival } from "../state/scope.js";

/** An operation on what a page holds, declared once for however its request arrives: as a tool, a method of a view or a host operation. */
export type Filed<Params, R> = <P extends Params, Who extends Principal = Principal>(arrival: Arrival<P, R, Who>) => Handler<P, R, Who>;

/** What reading what a page holds needs of it. */
export const toRead = <P, R, Who extends Principal = Principal>({ page }: Arrival<P, R, Who>): { target: FindTarget<P, Page, Who> } => ({ target: page(NEED.read) });

/** What changing what a page holds needs of it, and where the page keeps the requests it remembers. */
export const toChange = <P, R, Who extends Principal = Principal>({ page }: Arrival<P, R, Who>): { target: FindTarget<P, Page, Who>; remembers: (params: P, page: Page) => Remembered } => ({
  target: page(NEED.write),
  remembers: (_, { info }) => rememberedBy(info.pageId),
});
