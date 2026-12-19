import type { SlideElement } from "../../elements/elements.js";
import { THEMED_KINDS, type ThemedKind } from "../../theme/theme.js";

/** The kind whose look of the theme an element has. A group and a text without a tag have none. */
export const themedKindOf = ({ kind, attributes }: Pick<SlideElement, "kind" | "attributes">): ThemedKind | undefined => THEMED_KINDS.find((one) => one === (attributes.tag ?? kind));
