import * as v from "valibot";
import { MOST_DEEP } from "./limits.js";
import { EditRefused } from "./refusal.js";

/** A thing to be made, with what it holds. Without an `id` it gets one. */
export interface NewThing {
  id?: string | undefined;
  kind: string;
  set?: Record<string, unknown> | undefined;
  holds?: NewThing[] | undefined;
}

/** Where things go: beside another one, or first or last in one, or in none. */
export type ThingTarget = { side: "before" | "after"; of: string } | { side: "start" | "end"; in?: string | undefined };

/** One edit of what a document holds. `root` is a root of the model. A property that is set to null goes. */
export type ThingOp =
  | { op: "insert"; root: string; things: NewThing[]; at: ThingTarget }
  | { op: "move"; root: string; ids: string[]; at: ThingTarget }
  | { op: "delete"; root: string; ids: string[]; ifHash?: string[] | undefined; force?: boolean | undefined }
  | { op: "set"; root: string; id?: string | undefined; set: Record<string, unknown> };

export type OpOf<K extends ThingOp["op"]> = Extract<ThingOp, { op: K }>;

const PropertiesSchema = v.record(v.string(), v.unknown());

const ThingSchema: v.GenericSchema<NewThing> = v.strictObject({
  id: v.optional(v.string()),
  kind: v.string(),
  set: v.optional(PropertiesSchema),
  holds: v.optional(v.array(v.lazy(() => ThingSchema))),
});

const IdsSchema = v.array(v.string());

const AtSchema = v.variant("side", [
  v.strictObject({ side: v.picklist(["before", "after"]), of: v.string() }),
  v.strictObject({ side: v.picklist(["start", "end"]), in: v.optional(v.string()) }),
]);

const OpsSchema: v.GenericSchema<ThingOp[]> = v.array(
  v.variant("op", [
    v.strictObject({ op: v.literal("insert"), root: v.string(), things: v.array(ThingSchema), at: AtSchema }),
    v.strictObject({ op: v.literal("move"), root: v.string(), ids: IdsSchema, at: AtSchema }),
    v.strictObject({ op: v.literal("delete"), root: v.string(), ids: IdsSchema, ifHash: v.optional(IdsSchema), force: v.optional(v.boolean()) }),
    v.strictObject({ op: v.literal("set"), root: v.string(), id: v.optional(v.string()), set: PropertiesSchema }),
  ]),
);

/** The deepest that a value in an op is: two levels for each thing in another, and some around and in them. */
const DEEPEST = 2 * MOST_DEEP + 10;

const inside = (value: unknown): unknown[] => (typeof value === "object" && value !== null ? Object.values(value) : []);

const isTooDeep = (asked: unknown): boolean => {
  let level = [asked];
  for (let depth = 0; depth < DEEPEST && level.length > 0; depth += 1) level = level.flatMap(inside);
  return level.length > 0;
};

/** The ops that were asked for. Throws why when they are none. */
export const opsFrom = (asked: unknown): ThingOp[] => {
  if (isTooDeep(asked)) throw new EditRefused("limit", `Things may be ${String(MOST_DEEP)} deep in each other, and these are deeper.`);
  const result = v.safeParse(OpsSchema, asked);
  if (result.success) return result.output;
  const [issue] = result.issues;
  throw new EditRefused("op_form", `${v.getDotPath(issue) ?? "ops"}: ${issue.message}`);
};
