import type { LiveModel } from "@agentpages/protocol";
import { wordsRead } from "../review/words.js";
import { editOf } from "./editing.js";
import { proseFiles } from "./files.js";
import { proseOf } from "./live.js";
import { readOf } from "./reading.js";
import { strayInDocument } from "./foreign.js";

/** The model of a document: Yjs updates, checked and repaired, which an agent edits and reads as Markdown. Section 5.4 of the spec: `anchors` are the words that carry each thread. */
export const proseModel: LiveModel = proseOf({ strayIn: strayInDocument, edit: editOf, read: readOf, anchors: wordsRead, files: proseFiles });
