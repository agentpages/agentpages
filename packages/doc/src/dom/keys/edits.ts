import { type EditorState, Plugin, type Transaction } from "prosemirror-state";

/** What a key does to a page. Undefined when it is not for it to do anything. */
export type Edit = (state: EditorState) => Transaction | undefined;

const nameOf = ({ key, shiftKey, ctrlKey, altKey, metaKey }: KeyboardEvent): string =>
  Object.entries({ Ctrl: ctrlKey, Alt: altKey, Meta: metaKey, Shift: shiftKey })
    .flatMap(([name, isHeld]) => (isHeld ? [name] : []))
    .concat(key)
    .join("-");

/** Makes the edits of keys. */
export const editKeys = (edits: ReadonlyMap<string, Edit>): Plugin =>
  new Plugin({
    props: {
      handleKeyDown: (view, event) => {
        const edit = edits.get(nameOf(event))?.(view.state);
        if (edit !== undefined) view.dispatch(edit.scrollIntoView());
        return edit !== undefined;
      },
    },
  });
