import type { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { Abilities } from "./behavior.js";
import { caretIn, placeCaret } from "./caret.js";
import { type Bound, openState } from "./live/live.js";
import { pluginsOf } from "./plugins.js";

/** Shows a document in place of the one before, which the person may be in the middle of. */
export const openIn = ({ view, ...abilities }: Abilities & { view: EditorView }, [bound, telling]: [Bound, Plugin]): void => {
  const caret = caretIn(view.state);
  view.updateState(openState(bound, { random: abilities.random, plugins: [...pluginsOf({ ...abilities, text: bound.text }, view.state), telling] }));
  view.dispatch(placeCaret(view.state, caret));
};
