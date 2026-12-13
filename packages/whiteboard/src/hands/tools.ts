import type { ToolButton } from "@agentpages/parts";

/** A tool that makes an element with a box. */
export type BoxTool = "sticky" | "text" | "rect" | "ellipse" | "diamond";

/** A tool that draws a line between two ends. */
export type LineTool = "line" | "arrow";

/** What the pointer does. */
export type BoardTool = "select" | "hand" | BoxTool | LineTool;

export const BOARD_TOOLS: readonly (ToolButton<BoardTool> & { keys: string })[] = [
  { name: "select", label: "Select", keys: "V", icon: "M5 3.5v12l3.2-3 2 4.5 2-.9-2-4.4h4.3z" },
  { name: "hand", label: "Move the board", keys: "H", icon: "M7 10V5.2a1.2 1.2 0 0 1 2.4 0V9V4a1.2 1.2 0 0 1 2.4 0v5V5.2a1.2 1.2 0 0 1 2.4 0V12c0 3-1.8 5-4.6 5-2.4 0-3.5-1.2-4.6-3.2L3.6 10.8a1.2 1.2 0 0 1 2-1.3L7 11.5" },
  { name: "sticky", label: "Note", keys: "S", icon: "M3.5 3.5h13v8l-5 5h-8zM16.5 11.5h-5v5" },
  { name: "text", label: "Text", keys: "T", icon: "M4.5 6V4.5h11V6M10 4.5v11M8 15.5h4" },
  { name: "rect", label: "Box", keys: "R", icon: "M3.5 5h13v10h-13z" },
  { name: "ellipse", label: "Ellipse", keys: "O", icon: "M16.5 10a6.5 5.5 0 1 1-13 0 6.5 5.5 0 0 1 13 0z" },
  { name: "diamond", label: "Diamond", keys: "D", icon: "M10 3l7 7-7 7-7-7z" },
  { name: "arrow", label: "Arrow", keys: "A", icon: "M4 16 16 4M8.5 4H16v7.5" },
  { name: "line", label: "Line", keys: "L", icon: "M4 16 16 4" },
];

export const CHANGES: readonly ToolButton<"undo" | "redo">[] = [
  { name: "undo", label: "Undo", keys: "Mod+Z", icon: "M7.5 4 4 7.5 7.5 11M4 7.5h7.5a4.25 4.25 0 0 1 0 8.5H8" },
  { name: "redo", label: "Redo", keys: "Mod+Shift+Z", icon: "M12.5 4 16 7.5 12.5 11M16 7.5H8.5a4.25 4.25 0 0 0 0 8.5H12" },
];

const BY_KEY: ReadonlyMap<string, BoardTool> = new Map(BOARD_TOOLS.map(({ name, keys }) => [keys.toLowerCase(), name]));

/** The tool that a key takes. */
export const toolOf = (chord: string): BoardTool | undefined => BY_KEY.get(chord);

export const drawsLine = (tool: BoardTool): tool is LineTool => tool === "line" || tool === "arrow";
