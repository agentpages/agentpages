import { textOfAll } from "../css/nodes.js";
import type { Stray } from "./look.js";

const NONE = /^none$/iu;
const AUTO = /^auto$/iu;
const NOTHING = /^0(?:px|%)?$/iu;
const NORMAL = /^(?:normal|initial|unset|revert|inherit)$/iu;
const PLACED = /^(?:normal|stretch|start|flex-start|legacy)$/iu;

/** With which values a property that no slide has changes nothing. */
const IDLE: Readonly<Record<string, RegExp>> = {
  display: /^(?:inline|inline-block|list-item|flow-root|none)$/iu,
  "box-sizing": /^border-box$/iu,
  overflow: /^visible$/iu,
  "overflow-x": /^visible$/iu,
  "overflow-y": /^visible$/iu,
  "flex-wrap": /^nowrap$/iu,
  float: NONE,
  clear: NONE,
  "clip-path": NONE,
  mask: NONE,
  "mask-image": NONE,
  "backdrop-filter": NONE,
  animation: NONE,
  scale: NONE,
  translate: NONE,
  "border-image": NONE,
  outline: /^(?:none|0(?:px)?)(?: |$)/iu,
  "max-height": NONE,
  "min-width": /^(?:auto|0(?:px|%)?)$/iu,
  "aspect-ratio": AUTO,
  "text-indent": NOTHING,
  "border-spacing": /^0(?:px)?(?: 0(?:px)?)?$/iu,
  "border-collapse": /^collapse$/iu,
  "align-content": PLACED,
  "justify-items": PLACED,
  "justify-self": /^(?:auto|normal|stretch)$/iu,
  "grid-auto-flow": /^row$/iu,
  "background-clip": /^border-box$/iu,
  "background-origin": /^(?:padding|border)-box$/iu,
  "background-attachment": /^(?:scroll|local)$/iu,
  "transform-origin": /^(?:center(?: center)?|50%(?: 50%)?)$/iu,
  direction: /^ltr$/iu,
  content: /./u,
  "list-style-type": /./u,
  "list-style-position": /./u,
  "overflow-wrap": /./u,
  "word-wrap": /./u,
  "word-break": /^(?:normal|break-word)$/iu,
  hyphens: /^(?:manual|none)$/iu,
  "text-wrap": /^wrap$/iu,
  "font-stretch": NORMAL,
  "font-variant": NORMAL,
  "text-decoration-style": /^solid$/iu,
};

/** Whether a property that no slide has changes nothing here. A slide can then be kept without it. */
export const isIdle = ({ name, parts }: Stray): boolean => Object.hasOwn(IDLE, name) && IDLE[name]?.test(textOfAll(parts)) === true;

/** With which values a property changes so little that it is left out with a word. */
const SLIGHT: Readonly<Record<string, { value: RegExp; reason: string }>> = {
  "background-clip": { value: /^padding-box$/iu, reason: "a background goes under the border" },
};

/** What to say of a property that is left out and changes next to nothing. */
export const slightReason = ({ name, parts }: Stray): string | undefined => {
  const slight = Object.hasOwn(SLIGHT, name) ? SLIGHT[name] : undefined;
  return slight?.value.test(textOfAll(parts)) === true ? `${name}: ${textOfAll(parts)} is left out: ${slight.reason}.` : undefined;
};
