import type { Command, EditorState, Transaction } from "prosemirror-state";

/** What a key does to a page. Undefined when it is not for it to do anything. */
export type Edit = (state: EditorState) => Transaction | undefined;

export const commandOf =
  (edit: Edit): Command =>
  (state, dispatch = () => {}) => {
    const transaction = edit(state);
    if (transaction !== undefined) dispatch(transaction.scrollIntoView());
    return transaction !== undefined;
  };
