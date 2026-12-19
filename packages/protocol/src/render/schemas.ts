import * as v from "valibot";
import { idOf, PageIdSchema } from "../common/inputs.js";
import { CountSchema, IdSchema, type Raw, told } from "../common/schemas.js";
import type { RenderTools } from "./tools.js";
import type { RenderCrop } from "./types.js";

const SideSchema: Raw<number> = told(v.pipe(CountSchema, v.minValue(1)), "a whole number from 1");

const ShareSchema: Raw<number> = told(v.pipe(v.number(), v.minValue(0), v.maxValue(1)), "a share of the block, from 0 to 1");

const CropSchema: Raw<RenderCrop> = v.object({ x: ShareSchema, y: ShareSchema, width: ShareSchema, height: ShareSchema });

export const RENDER_TOOL_PARAMS: { readonly [T in keyof RenderTools]: Raw<RenderTools[T]["params"]> } = {
  pages_render: v.object({
    pageId: PageIdSchema,
    part: v.exactOptional(IdSchema),
    viewport: v.exactOptional(v.object({ width: SideSchema, height: SideSchema })),
    theme: v.exactOptional(v.picklist(["light", "dark"])),
    y: v.exactOptional(CountSchema),
    block: v.exactOptional(v.object({ id: idOf("the id of a block, as doc_read returns it"), crop: v.exactOptional(CropSchema) })),
  }),
};
