import type { ToolButton } from "@agentpages/parts";
import type { SelectionCommand } from "../stage/commands.js";

export type StageTool = SelectionCommand | "undo" | "redo";

/** The buttons that do something to what is selected on the slide. */
export const STAGE_TOOLS: readonly ToolButton<StageTool>[] = [
  { name: "undo", label: "Undo", keys: "Mod+Z", icon: "M7.5 4 4 7.5 7.5 11M4 7.5h7.5a4.25 4.25 0 0 1 0 8.5H8" },
  { name: "redo", label: "Redo", keys: "Mod+Shift+Z", icon: "M12.5 4 16 7.5 12.5 11M16 7.5H8.5a4.25 4.25 0 0 0 0 8.5H12" },
  { name: "group", label: "Group", keys: "Mod+G", icon: "M3 6V3h3M14 3h3v3M17 14v3h-3M6 17H3v-3M6.5 6.5h5v5h-5zM11.5 9h2v4.5H9v-2" },
  { name: "ungroup", label: "Ungroup", keys: "Mod+Shift+G", icon: "M3.5 3.5h6.5v6.5H3.5zM12.5 10h4v6.5H10v-4" },
  { name: "forward", label: "Bring forward", keys: "Mod+]", icon: "M10 16V4.5M5.5 9 10 4.5 14.5 9" },
  { name: "back", label: "Send back", keys: "Mod+[", icon: "M10 4v11.5M5.5 11l4.5 4.5 4.5-4.5" },
  { name: "duplicate", label: "Duplicate", keys: "Mod+D", icon: "M7 7h9.5v9.5H7zM13 7V3.5H3.5V13H7" },
  { name: "delete", label: "Delete", keys: "Delete", icon: "M3.5 5.5h13M8 5.5v-2h4v2M5 5.5l.8 11h8.4l.8-11" },
];
