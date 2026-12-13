import { WORDS } from "@agentpages/deck";
import { DECK, SLIDE, SLIDES, type TypesPublishParams } from "@agentpages/protocol";
import { wordsSchema } from "../words/words.js";

/** What publishes the type `slides`, whose pages show `html`: the input of `types_publish` without its `opId` and `baseVersion`. */
export const slidesType = (html: string): Omit<TypesPublishParams, "opId" | "baseVersion"> => ({
  typeId: "slides",
  title: "Slides",
  description: "A deck of slides that people and agents make together, and that people present.",
  instructions: "A deck is the live documents of `deck` and `slides`, under the models of those names, and what each element holds, in `words`, under the id of the element. Change all three in one commit.",
  collections: { [DECK]: { live: DECK }, [SLIDES]: { live: SLIDE }, [WORDS]: { schema: wordsSchema() } },
  exports: {},
  content: { html, permissions: { fullscreen: {} } },
});
