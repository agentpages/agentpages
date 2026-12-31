import JSZip from "jszip";
import { Relationships } from "./relationships.js";
import { tag } from "./xml.js";

const OPC = "http://schemas.openxmlformats.org/package/2006";
const OFFICE = "application/vnd.openxmlformats-officedocument.";
const date = new Date("1980-01-01T00:00:00Z");

type Data = string | Uint8Array | Promise<Uint8Array>;

export class Archive {
  readonly #zip = new JSZip();
  readonly #media = new Map<string, Map<Uint8Array, string>>();
  readonly #types: string[] = [tag("Default", { Extension: "rels", ContentType: "application/vnd.openxmlformats-package.relationships+xml" })];

  #write(path: string, content: Data): void {
    this.#zip.file(path, content, { date, createFolders: false });
  }

  part(path: string, { type, data, links }: { type: string; data: Data; links?: Relationships }): void {
    const mime = type.startsWith("image/") ? type : OFFICE + type;
    this.#types.push(tag("Override", { PartName: `/${path}`, ContentType: mime }));
    this.#write(path, data);
    if (links !== undefined) this.#relationships(path, links);
  }

  media(path: string, { type, data }: { type: string; data: Uint8Array }): string {
    const byType = this.#media.get(type) ?? new Map<Uint8Array, string>();
    const kept = byType.get(data);
    if (kept !== undefined) return kept;
    this.part(`ppt/${path}`, { type, data });
    byType.set(data, path);
    this.#media.set(type, byType);
    return path;
  }

  #relationships(path: string, links: Relationships): void {
    const split = path.lastIndexOf("/") + 1;
    this.#write(`${path.slice(0, split)}_rels/${path.slice(split)}.rels`, tag("Relationships", { xmlns: `${OPC}/relationships`, $: links.entries.join("") }));
  }

  bytes(main: string): Promise<Uint8Array> {
    const root = new Relationships();
    root.add("officeDocument", main);
    this.#relationships("", root);
    this.#write("[Content_Types].xml", tag("Types", { xmlns: `${OPC}/content-types`, $: this.#types.join("") }));
    return this.#zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  }
}
