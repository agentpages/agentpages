import type { BoardTools } from "../boards/tools.js";
import type { CommentsTools } from "../comments/tools.js";
import type { ConvertMethods } from "../convert/methods.js";
import type { DocTools } from "../documents/tools.js";
import type { ToolsOf } from "../extension/names.js";
import type { FilesMethods } from "../files/methods.js";
import type { PagesTools } from "../pages/tools.js";
import type { RenderTools } from "../render/tools.js";
import type { StateMethods } from "../state/methods.js";
import type { TypesTools } from "../types/tools.js";

/** Every tool of a Store. */
export interface Tools extends ToolsOf<StateMethods>, ToolsOf<FilesMethods>, ToolsOf<ConvertMethods>, PagesTools, CommentsTools, RenderTools, TypesTools, DocTools, BoardTools {}

export type ToolName = keyof Tools;
