import { answered, type Editor } from "./doc-editor.ts";
import { inTurn } from "./store.ts";

/** The Store takes so many saves, one after the other. */
export const answeredAll = (editor: Editor, saves: number): Promise<unknown> =>
  inTurn(Array.from({ length: saves }), async () => {
    await answered(editor);
    editor.timers.advance(250);
  });
