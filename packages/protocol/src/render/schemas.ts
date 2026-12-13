import * as v from "valibot";
import { PageIdSchema } from "../common/inputs.js";
import { CountSchema, IdSchema, type Raw, told } from "../common/schemas.js";
import type { RenderTools } from "./tools.js";

const SideSchema: Raw<number> = told(v.pipe(CountSchema, v.minValue(1)), "a whole number from 1");

export const RENDER_TOOL_PARAMS: { readonly [T in keyof RenderTools]: Raw<RenderTools[T]["params"]> } = {
  pages_render: v.object({
    pageId: PageIdSchema,
    part: v.exactOptional(IdSchema),
    viewport: v.exactOptional(v.object({ width: SideSchema, height: SideSchema })),
    theme: v.exactOptional(v.picklist(["light", "dark"])),
    y: v.exactOptional(CountSchema),
  }),
};
