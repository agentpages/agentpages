import { type Files, reasonOf, saveDownload } from "@agentpages/client";
import { DOC_EXPORTS, DOC_FORMATS, DOC_IMPORT, PDF_FORMAT, type Timers } from "@agentpages/protocol";
import { freshId } from "@agentpages/prose";
import type { Shelf } from "../../shelf/shelf.js";
import { createToast } from "../tabs/toast.js";
import type { MenuGroup } from "./look.js";
import { iconButton, make } from "./make.js";

/** What downloads and imports need: the files of the page, the tab that is open, and what opens another. */
export interface FileSetup {
  files: Files;
  shelf: Shelf;
  random: () => number;
  timers: Timers;
  tab: () => string;
  open: (tab: string) => void;
}

interface Format {
  format: string;
  title: string;
  extension: string;
}

const formatOf = (format: (typeof DOC_FORMATS)[number]): Format => {
  const { title, extension } = DOC_EXPORTS[format];
  return { format, title, extension };
};

const DOWNLOADS: readonly Format[] = [...DOC_FORMATS.map(formatOf), { format: PDF_FORMAT, title: "PDF", extension: PDF_FORMAT }];

const download = async ({ format, extension }: Format, { files, shelf, tab }: FileSetup): Promise<string> => {
  const name = `${shelf.names().tabs.find((one) => one.id === tab())?.name ?? "Document"}.${extension}`;
  const got = await files.download({ format, part: tab() });
  return got.ok ? saveDownload(got.value, name) : reasonOf(got.fault);
};

const imported = async (file: File, { files, random, open }: FileSetup): Promise<string> => {
  const [id, tab] = [freshId(new Set(), random), freshId(new Set(), random)];
  const put = await files.put({ id, name: file.name, mimeType: DOC_EXPORTS[DOC_IMPORT].mimeType, bytes: new Uint8Array(await file.arrayBuffer()) });
  const made = put.ok ? await files.import({ fileId: id, id: tab }) : put;
  void files.delete(id);
  if (!made.ok) return reasonOf(made.fault);
  open(tab);
  return [`Imported ${file.name}.`, ...made.value.notices].join(" ");
};

const picker = (act: (file: File) => void): HTMLInputElement => {
  const input = make("input", { attributes: { type: "file", accept: `.${DOC_EXPORTS[DOC_IMPORT].extension}`, hidden: "" } });
  input.addEventListener("change", () => {
    const [file] = input.files ?? [];
    input.value = "";
    if (file !== undefined) act(file);
  });
  return input;
};

/** The group of a document's menu that downloads the open tab as each format and, for who may write, imports a Word file as a new tab. */
export const createFileGroup = (beside: HTMLElement, setup: FileSetup): MenuGroup => {
  const toast = createToast(beside, setup.timers);
  const tell = (words: Promise<string>): void => {
    void words.then(toast.show);
  };
  const input = picker((file) => { tell(imported(file, setup)); });
  const downloads = DOWNLOADS.map((format) => iconButton({ label: `Download ${format.title}`, sign: format.title, act: () => { tell(download(format, setup)); } }));
  const importing = iconButton({ label: "Import Word", sign: "Import", act: () => { input.click(); } });
  const element = make("div", { attributes: { role: "group", "aria-label": "File" }, children: [make("small", { children: ["File"] }), ...downloads, importing, input] });
  return { element, show: (editable) => { importing.hidden = !editable; }, close: toast.close };
};
