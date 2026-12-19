import type { Fault } from "../requests/types.js";
import type { Download } from "./files.js";

/** Why something was not done, in the words of the server when it has some. */
export const reasonOf = (fault: Fault): string => (fault.kind === "failure" ? fault.failure.message : "That did not work. Try again.");

/** Gives the person a downloaded file under this name, and says so with what the file lacks. */
export const saveDownload = ({ bytes, mimeType, losses }: Download, name: string): string => {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mimeType }));
  const link = document.createElement("a");
  Object.assign(link, { href: url, download: name });
  link.click();
  URL.revokeObjectURL(url);
  return [`Downloaded ${name}.`, ...losses].join(" ");
};
