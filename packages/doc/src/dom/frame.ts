import { DEPTH_STYLES } from "./depths.js";

/** Puts below the editor in an element what it needs beside it: its styles, and the line that says how the document is. */
export const addFrame = (element: Element): HTMLElement => {
  const [styles, line] = [element.ownerDocument.createElement("style"), element.ownerDocument.createElement("p")];
  styles.textContent = DEPTH_STYLES;
  line.setAttribute("role", "status");
  element.append(styles, line);
  return line;
};
