import type { ElementKind } from "../../elements/elements.js";
import type { ElementAttributes } from "../../properties/attributes.js";
import { THEMED_KINDS, type ThemedKind } from "../../theme/theme.js";
import { lookOfTag } from "../look/base.js";
import type { LookEntries, Environment } from "../look/look.js";
import type { HtmlBox } from "./boxes.js";
import type { DraftContent, ElementDraft } from "./draft.js";
import { isRaised } from "./place.js";

const isThemed = (kind: string): kind is ThemedKind => THEMED_KINDS.some((one) => one === kind);

interface Parts {
  kind: ElementKind;
  entries?: LookEntries;
  attributes?: ElementAttributes;
  children?: ElementDraft[];
  content?: DraftContent | undefined;
}

/** An element as it was written, as one of a slide. */
export const draftOf = ({ node, look }: HtmlBox, { kind, entries = look.entries, attributes = {}, children = [], content }: Parts): ElementDraft => {
  const themed = attributes.tag ?? kind;
  return {
    node,
    entries: new Map(entries),
    themed: isThemed(themed) ? themed : undefined,
    tagLook: lookOfTag(themed),
    around: look.around,
    kind,
    attributes,
    children,
    content,
    isRaised: isRaised(look),
  };
};

/** An element that nobody wrote, around what stands in no element of its own. */
export const bareDraft = (around: Environment): Omit<ElementDraft, "kind"> => ({
  node: undefined,
  entries: new Map(),
  themed: undefined,
  tagLook: {},
  around,
  attributes: {},
  children: [],
  content: undefined,
  isRaised: false,
});

/** Words that no element of their own holds. */
export const looseText = (around: Environment, content: DraftContent): ElementDraft => ({ ...bareDraft(around), kind: "text", content });
