import { BOARD, type TypesPublishParams } from "@agentpages/protocol";
import { GUIDES } from "./guides/index.js";

/** What publishes the type `whiteboard`, whose pages show `html`: the input of `types_publish` without its `opId` and `baseVersion`. */
export const whiteboardType = (html: string): Omit<TypesPublishParams, "opId" | "baseVersion"> => ({
  typeId: "whiteboard",
  title: "Whiteboard",
  description: "A board without edges, for notes, diagrams and drawings that people and agents put there together.",
  guides: GUIDES,
  collections: { [BOARD]: { live: BOARD } },
  exports: {},
  content: { html },
});
