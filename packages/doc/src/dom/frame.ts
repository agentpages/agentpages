import type { Timers } from "@agentpages/protocol";
import { DEPTH_STYLES } from "./depths.js";
import { createLook, type MenuLook } from "./menus/look.js";
import { createStatusLine, type StatusLine } from "./status.js";

/** What is around an editor: the line that says how the document is, and how it looks. */
export interface EditorFrame {
  line: StatusLine;
  look: MenuLook;
}

/** Puts around the editor in an element what it needs beside it: its styles, how the document looks, and the line that says how it is. */
export const addFrame = (element: Element, { editor, timers }: { editor: HTMLElement; timers: Timers }): EditorFrame => {
  const [styles, line] = [element.ownerDocument.createElement("style"), element.ownerDocument.createElement("p")];
  styles.textContent = DEPTH_STYLES;
  line.setAttribute("role", "status");
  element.append(styles, line);
  return { line: createStatusLine(line, timers), look: createLook(editor) };
};
