import { BOARD, type TypesPublishParams } from "@agentpages/protocol";

/** What publishes the type `whiteboard`, whose pages show `html`: the input of `types_publish` without its `opId` and `baseVersion`. */
export const whiteboardType = (html: string): Omit<TypesPublishParams, "opId" | "baseVersion"> => ({
  typeId: "whiteboard",
  title: "Whiteboard",
  description: "A board without edges, for notes, diagrams and drawings that people and agents put there together.",
  guides: { board: "What is on a board is its live document `main` in `board`, under the model of that name. `pages_render` shows all of it." },
  collections: { [BOARD]: { live: BOARD } },
  exports: {},
  content: { html },
});
