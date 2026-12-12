import type { Fault, Files } from "@agentpages/client";
import { DOC_EXPORTS, DOC_FORMATS, DOC_IMPORT, PDF_FORMAT, type Timers } from "@agentpages/protocol";
import { freshId } from "@agentpages/prose";
import type { Shelf } from "../../shelf/shelf.js";
import { createToast } from "../tabs/toast.js";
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

/** Why a file was not made, in the words of the server when it has some. */
const reasonOf = (fault: Fault): string => (fault.kind === "failure" ? fault.failure.message : "That did not work. Try again.");

const said = (done: string, losses: readonly string[]): string => [done, ...losses].join(" ");

const save = ({ bytes, name, type }: { bytes: Uint8Array; name: string; type: string }): void => {
  const url = URL.createObjectURL(new Blob([bytes.slice()], { type }));
  make("a", { attributes: { href: url, download: name } }).click();
  URL.revokeObjectURL(url);
};

const download = async ({ format, extension }: Format, { files, shelf, random, tab }: FileSetup): Promise<string> => {
  const id = freshId(new Set(), random);
  const name = `${shelf.names().tabs.find((one) => one.id === tab())?.name ?? "Document"}.${extension}`;
  const exported = await files.export({ fileId: id, name, format, tab: tab() });
  const got = exported.ok ? await files.get(id) : exported;
  void files.delete(id);
  if (!exported.ok) return reasonOf(exported.fault);
  if (!got.ok) return reasonOf(got.fault);
  save({ bytes: got.value.bytes, name, type: got.value.file.mimeType });
  return said(`Downloaded ${name}.`, exported.value.losses);
};

const imported = async (file: File, { files, random, open }: FileSetup): Promise<string> => {
  const [id, tab] = [freshId(new Set(), random), freshId(new Set(), random)];
  const put = await files.put({ id, name: file.name, mimeType: DOC_EXPORTS[DOC_IMPORT].mimeType, bytes: new Uint8Array(await file.arrayBuffer()) });
  const made = put.ok ? await files.import({ fileId: id, id: tab }) : put;
  void files.delete(id);
  if (!made.ok) return reasonOf(made.fault);
  open(tab);
  return said(`Imported ${file.name}.`, made.value.notices);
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

/** The group of a document's menu that downloads the open tab as each format, and imports a Word file as a new tab. */
export const createFileGroup = (beside: HTMLElement, setup: FileSetup): { element: HTMLElement; close: () => void } => {
  const toast = createToast(beside, setup.timers);
  const tell = (words: Promise<string>): void => {
    void words.then(toast.show);
  };
  const input = picker((file) => { tell(imported(file, setup)); });
  const downloads = DOWNLOADS.map((format) => iconButton({ label: `Download ${format.title}`, sign: format.title, act: () => { tell(download(format, setup)); } }));
  const importing = iconButton({ label: "Import Word", sign: "Import", act: () => { input.click(); } });
  const element = make("div", { attributes: { role: "group", "aria-label": "File" }, children: [make("small", { children: ["File"] }), ...downloads, importing, input] });
  return { element, close: toast.close };
};
