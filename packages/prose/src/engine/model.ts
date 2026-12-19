import type { LiveModel } from "@agentpages/protocol";
import { editOf } from "./editing.js";
import { proseFiles } from "./files.js";
import { proseOf } from "./live.js";
import { readOf } from "./reading.js";
import { strayInDocument } from "./strays.js";

/** The model of a document: Yjs updates, checked and repaired, which an agent edits and reads as Markdown. */
export const proseModel: LiveModel = proseOf({ strayIn: strayInDocument, edit: editOf, read: readOf, files: proseFiles });
