import type { Files } from "@agentpages/client";
import { Plugin, PluginKey, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { Edit } from "../keys/edits.js";
import { schema } from "../schema/schema.js";

const key = new PluginKey<object>("pictures");
const FIRST = {};

/** Asks for a file to show as a picture, where the editor can store files. */
export const pickPicture: Edit = (state) => state.tr.setMeta(key, true);

const isPicture = (file: File): boolean => file.type.startsWith("image/");

const idOf = (random: () => number): string => `picture-${Math.floor(random() * 36 ** 8).toString(36).padStart(8, "0")}`;

/** Stores a file of the page and puts a picture of it at the caret, with its name as words that say what it shows. */
const upload = async (view: EditorView, { file, files, random }: { file: File; files: Files; random: () => number }): Promise<void> => {
  const id = idOf(random);
  const put = await files.put({ id, name: file.name, mimeType: file.type, bytes: new Uint8Array(await file.arrayBuffer()) });
  if (!put.ok || view.isDestroyed) return;
  const alt = file.name.replace(/\.[^.]*$/u, "").replaceAll(/[-_]+/gu, " ");
  view.dispatch(view.state.tr.replaceSelectionWith(schema.nodes.picture.create({ file: id, alt })).scrollIntoView());
};

const uploadAll = (view: EditorView, { list, files, random }: { list: FileList | null | undefined; files: Files; random: () => number }): boolean => {
  const pictures = [...(list ?? [])].filter(isPicture);
  for (const file of pictures) void upload(view, { file, files, random });
  return pictures.length > 0;
};

const picker = (view: EditorView, picked: (list: FileList | null) => void): HTMLInputElement => {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.hidden = true;
  input.addEventListener("change", () => {
    picked(input.files);
    input.value = "";
  });
  view.dom.after(input);
  return input;
};

const asked = (transaction: Transaction, before: object): object => (transaction.getMeta(key) === true ? {} : before);

/** Pictures pasted, dropped or picked are stored as files of the page and shown where they go. */
export const pictures = ({ files, random }: { files: Files | undefined; random: () => number }): Plugin[] =>
  files === undefined
    ? []
    : [
        new Plugin<object>({
          key,
          state: { init: () => FIRST, apply: asked },
          props: {
            handlePaste: (view, event) => uploadAll(view, { list: event.clipboardData?.files, files, random }),
            handleDrop: (view, event) => uploadAll(view, { list: event.dataTransfer?.files, files, random }),
          },
          view: (view) => {
            const input = picker(view, (list) => {
              uploadAll(view, { list, files, random });
            });
            let seen: object | undefined = FIRST;
            return {
              update: () => {
                const wanted = key.getState(view.state);
                if (wanted !== seen) input.click();
                seen = wanted;
              },
              destroy: () => {
                input.remove();
              },
            };
          },
        }),
      ];
