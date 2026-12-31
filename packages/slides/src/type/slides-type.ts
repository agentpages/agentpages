import { DECK_GUIDES } from "@agentpages/deck";
import { DATA, DECK, DECK_EXPORTS, type JsonSchema, SLIDE, SLIDES, type TypesPublishParams, WORDS } from "@agentpages/protocol";

/** The schema of a document that is one text with a name. */
const textNamed = (name: string): JsonSchema => ({ type: "object", properties: { [name]: { type: "string" } }, required: [name], additionalProperties: false });

/** What publishes the type `slides`, whose pages show `html`: the input of `types_publish` without its `opId` and `baseVersion`. */
export const slidesType = (html: string): Omit<TypesPublishParams, "opId" | "baseVersion"> => ({
  typeId: "slides",
  title: "Slides",
  description: "A deck of slides that people and agents make together, and that people present.",
  guides: DECK_GUIDES,
  collections: { [DECK]: { live: DECK }, [SLIDES]: { live: SLIDE }, [WORDS]: { live: WORDS }, [DATA]: { schema: { anyOf: [textNamed("csv"), textNamed("svg")] } } },
  exports: DECK_EXPORTS,
  content: { html, permissions: { fullscreen: {} } },
});
