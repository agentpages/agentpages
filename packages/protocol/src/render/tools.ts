import type { RenderInput, RenderResult } from "./types.js";

export interface RenderTools {
  pages_render: { params: RenderInput; result: RenderResult };
}
