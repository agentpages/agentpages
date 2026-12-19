import type { ElementAttributes } from "../../properties/attributes.js";
import { missingFile } from "./attributes.js";
import { behindOf, pictureEntries } from "./backing.js";
import { type HtmlBox, isBlank } from "./boxes.js";
import type { ElementDraft } from "./draft.js";
import type { HtmlMaking } from "./making.js";
import { draftOf } from "./parts.js";

/** Reads the pictures that CSS puts behind elements. */
export class Pictures {
  readonly #making: HtmlMaking;

  constructor(making: HtmlMaking) {
    this.#making = making;
  }

  /** What is behind an element, as elements that are pinned in it. */
  behind(box: HtmlBox): ElementDraft[] {
    const behind = behindOf(box.look);
    for (const { attributes } of behind) if (attributes.file !== undefined) attributes.file = this.#fileOf(box, attributes.file);
    return behind;
  }

  /** An element that is nothing but the picture behind it. */
  of(box: HtmlBox, attributes: ElementAttributes): ElementDraft | undefined {
    const picture = box.children.every(isBlank) ? pictureEntries(box.look) : undefined;
    return picture && draftOf(box, { kind: "picture", entries: picture.entries, attributes: { ...attributes, file: this.#fileOf(box, picture.source) } });
  }

  #fileOf({ node, look }: HtmlBox, source: string): string {
    const id = source.replace(/^file:/u, "");
    if (!source.startsWith("file:") || !this.#making.files.has(id)) missingFile(this.#making, { node, property: "background", id: source, place: look.entries.get("background")?.declaration?.place });
    return id;
  }
}
