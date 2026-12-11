import type { State } from "@agentpages/client";
import type { Timers } from "@agentpages/protocol";
import type { Shelf } from "../shelf/shelf.js";
import { DEPTH_STYLES } from "./depths.js";
import { createHistory, type History } from "./history/history.js";
import { createFileGroup, type FileSetup } from "./menus/files.js";
import { createLook, type Look } from "./menus/look.js";
import { createStatusLine, type StatusLine } from "./status.js";

/** What is around an editor: the line that says how the document is, how it looks, and its earlier versions. */
export interface EditorFrame {
  line: StatusLine;
  look: Look;
  history: History;
}

interface FrameSetup {
  editor: HTMLElement;
  timers: Timers;
  state: State;
  shelf: Shelf;
  /** The tab that is open. */
  tab: () => string;
  /** What downloads and imports need, when the page has files. */
  files?: Omit<FileSetup, "timers" | "shelf" | "tab">;
}

/** Puts around the editor in an element what it needs beside it: its styles, how the document looks, its versions, and the line that says how it is. */
export const addFrame = (element: Element, { editor, timers, state, shelf, tab, files }: FrameSetup): EditorFrame => {
  const [styles, line] = [element.ownerDocument.createElement("style"), element.ownerDocument.createElement("p")];
  styles.textContent = DEPTH_STYLES;
  line.setAttribute("role", "status");
  element.append(styles, line);
  const history = createHistory(editor, { state, shelf, tab });
  const group = files && createFileGroup(editor, { ...files, timers, shelf, tab });
  const look = createLook(editor, group === undefined ? [] : [group.element]);
  return { line: createStatusLine(line, timers), look: { ...look, close: () => { group?.close(); look.close(); } }, history };
};
