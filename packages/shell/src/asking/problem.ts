import type { Answer } from "@agentpages/protocol";

const UNREADABLE = "The server sent an answer that cannot be read.";

/** Why a request failed, in words for the viewer. */
export const problemOf = (answer: Answer): string => (answer.kind === "failure" ? answer.failure.message : UNREADABLE);
