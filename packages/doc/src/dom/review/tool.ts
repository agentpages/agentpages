import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { MoreTool } from "../menus/bubble.js";
import { iconButton, lineButton } from "../menus/make.js";
import { blockChosen, chosenLetters } from "./letters.js";
import { reviewOf } from "./state.js";
import { type CommentPorts, compose } from "./threads.js";

/** Whether the person chose something to comment on, and the host shows threads. */
const canCompose = (state: EditorState, { text, commenting }: CommentPorts): boolean =>
  commenting !== undefined && reviewOf(state).threads !== undefined && chosenLetters(state, { text, names: commenting.names() }) !== undefined;

/** The button that lets a person comment on the words, once the host shows threads. */
export const commentTool =
  (ports: CommentPorts): MoreTool =>
  (view) => {
    const element = iconButton({ label: "Comment", icon: "comment", keys: "Mod-Alt-M", act: () => { compose(view, ports); } });
    return {
      element,
      update: (state) => {
        element.hidden = !canCompose(state, ports);
      },
    };
  };

/** The line in the menus of a table that lets a person comment on the cell they are in. */
export const commentLine =
  (ports: CommentPorts) =>
  (view: EditorView): HTMLElement[] =>
    canCompose(view.state, ports) ? [lineButton({ label: "Comment on the cell", icon: "comment", act: () => { compose(view, ports); } })] : [];

/** The line in the menu of a block that lets a person comment on all of it: a picture, a chart or an empty block too. */
export const blockLine =
  (ports: CommentPorts) =>
  (view: EditorView): HTMLElement[] => {
    const block = blockChosen(view.state);
    if (block === undefined || ports.commenting === undefined || reviewOf(view.state).threads === undefined) return [];
    return [lineButton({ label: "Comment on the block", icon: "comment", act: () => { compose(view, { ...ports, on: block }); } })];
  };
