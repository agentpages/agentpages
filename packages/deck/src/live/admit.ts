import { changedKeys, type Entries, inRoot } from "../entries/entries.js";
import { faultMessage, type PropertyFault, type PropertyWrite } from "../properties/check.js";
import { ONLY_TRUE } from "../properties/look.js";
import { type Rule, shown } from "../properties/rule.js";
import { EditRefused } from "../edit/refusal.js";
import { ID, isPresent, type DocumentLayout, namedBy, PLACED, type Thing, thingsIn, type ThingsRule } from "../things/things.js";

/** Entries before and after a merge. */
type BeforeAfter = [was: ReadonlyMap<string, unknown>, now: ReadonlyMap<string, unknown>];

/** What every thing has, whatever its kind. */
const ownRule = ({ kinds }: ThingsRule, property: string): Rule<unknown> | undefined =>
  new Map<string, Rule<unknown>>([
    ["kind", { allowed: [...kinds.keys()].join(", "), allows: (value): value is unknown => typeof value === "string" && kinds.has(value) }],
    ["place", PLACED],
    ["gone", ONLY_TRUE],
  ]).get(property);

/** What is wrong with a property of a thing. One whose kind is not known may have what any kind has. */
const propertyFault = (rule: ThingsRule, [kind, write]: [string | undefined, PropertyWrite]): PropertyFault | undefined => {
  const [property, value] = write;
  const own = ownRule(rule, property);
  if (own !== undefined) return own.allows(value) ? undefined : { code: "attribute_value", property, received: shown(value), allowed: own.allowed };
  const faults = [...rule.kinds].filter(([name]) => name === (kind ?? name)).map(([, { fault }]) => fault(write));
  return faults.includes(undefined) ? undefined : faults[0];
};

const refuse = ([root, id, fault]: [string, string, PropertyFault]): never => {
  throw new EditRefused(fault.code, `${root}${id === "" ? "" : ` ${id}`}: ${faultMessage(fault)}`);
};

const mustKeepKind = (was: Thing | undefined, now: Thing | undefined): void => {
  if (!isPresent(was) || now?.kind === undefined || now.kind === was.kind) return;
  throw new EditRefused("id_taken", `${was.id} is a ${was.kind}, and stays one. Give the ${now.kind} an id of its own.`);
};

/** The keys that a step wrote, each with what it holds now. */
const writtenIn = ([was, now]: BeforeAfter): PropertyWrite[] => changedKeys([was, now]).filter((key) => now.has(key)).map((key) => [key, now.get(key)]);

const checkThings = ([root, rule]: [string, ThingsRule], [was, now]: BeforeAfter): void => {
  const [before, things] = [thingsIn(was), thingsIn(now)];
  for (const [key, value] of writtenIn([was, now])) {
    const [id, property] = namedBy(key);
    if (!ID.allows(id)) throw new EditRefused("op_form", `${root} has no entry ${shown(key)}. A key is an id, / and a property, such as k3f9a/place.`);
    mustKeepKind(before.get(id), things.get(id));
    const fault = propertyFault(rule, [things.get(id)?.kind, [property, value]]);
    if (fault !== undefined) refuse([root, id, fault]);
  }
};

/** Refuses what a merge brought that a document with a layout cannot hold. */
export const admit = ({ things, values }: DocumentLayout, [was, now]: [Entries, Entries]): void => {
  for (const [root, check] of values) {
    const fault = writtenIn([inRoot(was, root), inRoot(now, root)]).map(check).find((one) => one !== undefined);
    if (fault !== undefined) refuse([root, "", fault]);
  }
  for (const [root, rule] of things) checkThings([root, rule], [inRoot(was, root), inRoot(now, root)]);
};
