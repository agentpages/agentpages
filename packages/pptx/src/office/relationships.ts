import { R, tag } from "./xml.js";

export class Relationships {
  readonly entries: string[] = [];

  add(type: string, target: string): string {
    const id = `rId${String(this.entries.length + 1)}`;
    this.entries.push(tag("Relationship", { Id: id, Type: `${R}/${type}`, Target: target, TargetMode: type === "hyperlink" ? "External" : undefined }));
    return id;
  }
}
