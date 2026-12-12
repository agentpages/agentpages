import { ID_PATTERN } from "@agentpages/protocol";
import type { PropertyFault, PropertyWrite } from "../properties/check.js";
import { matching, type Rule } from "../properties/rule.js";
import { ORDER_PATTERN } from "./order.js";

/** Where a thing stands: in another one, or in none, and before or after the others there. */
export interface ThingPlace {
  parent?: string;
  order: string;
}

/** What has an id in a document: an element, a slide, a section or a style. */
export interface Thing {
  id: string;
  kind: string | undefined;
  place: ThingPlace | undefined;
  isGone: boolean;
  /** All that it has, these among it. */
  properties: ReadonlyMap<string, unknown>;
}

/** A thing that is there. */
export interface Present extends Thing {
  kind: string;
  place: ThingPlace;
}

/** What things of a kind may have and hold. */
export interface KindRule {
  holds: readonly string[];
  fault: (write: PropertyWrite) => PropertyFault | undefined;
}

/** What a root of things holds. */
export interface ThingsRule {
  kinds: ReadonlyMap<string, KindRule>;
  /** How many of them there may be. */
  most: number;
}

/** What a document holds: things in some roots, and single values in the others. */
export interface Layout {
  things: ReadonlyMap<string, ThingsRule>;
  values: ReadonlyMap<string, (write: PropertyWrite) => PropertyFault | undefined>;
}

export const rootsOf = ({ things, values }: Layout): string[] => [...values.keys(), ...things.keys()];

const ORDER = matching(ORDER_PATTERN, "letters and digits");

export const ID: Rule<string> = matching(ID_PATTERN, "1 to 128 letters, digits, _ and -");

const isPlace = (value: object): value is ThingPlace => {
  const { order, parent = "none", ...others }: Record<string, unknown> = { ...value };
  return ORDER.allows(order) && ID.allows(parent) && Object.keys(others).length === 0;
};

export const PLACED: Rule<ThingPlace> = {
  allowed: '{"order": …}, letters and digits of which the last is not 0, and the id of what it is in, if anything, as in {"parent":"k3f9a","order":"V"}',
  allows: (value): value is ThingPlace => typeof value === "object" && value !== null && isPlace(value),
};

/** The id and the property that a key of a root of things names. The id is empty when the key names none. */
export const namedBy = (key: string): [id: string, property: string] => {
  const cut = key.indexOf("/");
  return [key.slice(0, Math.max(cut, 0)), key.slice(cut + 1)];
};

const thingOf = (id: string, properties: ReadonlyMap<string, unknown>): Thing => {
  const [kind, place] = [properties.get("kind"), properties.get("place")];
  return { id, kind: typeof kind === "string" ? kind : undefined, place: PLACED.allows(place) ? place : undefined, isGone: properties.has("gone"), properties };
};

/** The things of a root, those that are not there among them. */
export const thingsIn = (entries: ReadonlyMap<string, unknown>): Map<string, Thing> => {
  const held = new Map<string, Map<string, unknown>>();
  for (const [key, value] of entries) {
    const [id, property] = namedBy(key);
    const properties = held.get(id) ?? new Map<string, unknown>();
    held.set(id, properties.set(property, value));
  }
  return new Map([...held].map(([id, properties]) => [id, thingOf(id, properties)]));
};

export const isPresent = (thing: Thing | undefined): thing is Present => thing?.kind !== undefined && thing.place !== undefined && !thing.isGone;
