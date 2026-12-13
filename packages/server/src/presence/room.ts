import type { PresenceLimits } from "@agentpages/protocol";
import type { Attendee, Onlooker, Presences } from "../ports/presences.js";

/** How many views of one page a signed-in viewer is present with. Those that came last are. */
const PER_PERSON = 10;

/** Who sets something: one view, and the person who looks at it when the Store knows them. */
interface Setter {
  seat: Onlooker;
  person: string | undefined;
}

const isOf =
  ({ seat, person }: Setter) =>
  (view: Attendee): boolean =>
    view.key === seat.key || (view.isSet && view.person === person);

/** Whether there is room for someone nobody knows. Together they have half of a page, since each may say to be many. */
const hasGuestRoom = (theirs: Attendee[], maxViews: number): boolean => theirs.length <= Math.max(1, Math.floor(maxViews / 2));

/** The views of a person that are too many, when there is room for the one that sets. Nothing when there is none. */
const outdated = (theirs: Attendee[], { key }: Onlooker): Attendee[] | undefined => {
  const tooMany = theirs.slice(0, Math.max(0, theirs.length - PER_PERSON));
  return tooMany.some((view) => view.key === key) ? undefined : tooMany;
};

/** Makes room for a view that stays, and says whether there is any (PRESENCE-7). */
export const makeRoom = (presences: Presences, { maxViews }: PresenceLimits) => (setter: Setter): boolean => {
  const { seat, person } = setter;
  const { others } = presences.read(seat);
  const theirs = presences.attending(seat.pageId).filter(isOf(setter));
  if (person === undefined) return hasGuestRoom(theirs, maxViews) && others.length < maxViews;
  const leaving = outdated(theirs, seat);
  if (leaving === undefined || others.length - leaving.length >= maxViews) return false;
  leaving.forEach(({ key }) => { presences.unset({ pageId: seat.pageId, key }); });
  return true;
};
