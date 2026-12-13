import type { LiveModel } from "@agentpages/protocol";
import type { DocumentLayout } from "../things/things.js";
import { editorOf, type EditThings } from "./edit.js";
import { modelOf, type ThingsModel } from "./model.js";

/** A kind of live document: what a Store asks of it, and the same for whoever has one open. */
export interface LiveThings {
  model: LiveModel;
  edit: EditThings;
}

/** The live documents of a layout, and what an agent may ask of them. */
export const liveThings = (layout: DocumentLayout, model: ThingsModel): LiveThings => ({ model: modelOf(layout, model), edit: editorOf(layout) });
