import type { Inspection } from "@agentpages/protocol";
import { ok, type Outcome, type Refusal, refuse } from "../pipeline/index.js";
import type { Picture, Rendered, Renderer, RenderJob } from "../ports/renderer.js";

const REFUSALS: Record<"overrun" | "failed", Refusal> = {
  overrun: { error: "LimitExceeded", message: "The page took too long or too much memory, so there is no picture or file of it. Ask for one `part` of it, or change the page, and try again." },
  failed: { error: "Unavailable", message: "The browser failed. Repeat the request." },
};

const failed = (): { kind: "failed" } => ({ kind: "failed" });

/** Refuses a part of a page whose view knows of none. */
export const NO_PARTS: Refusal = { error: "InvalidParams", message: "This page has no parts. Leave `part` out to see all of it." };

/** Refuses a part that a page does not have, and names those that it has. */
export const absent = (part: string, { parts }: Pick<Inspection, "parts">): Refusal => ({
  error: "NotFound",
  message: parts.length === 0 ? `The page has no part ${part}, nor any other.` : `The page has no part ${part}. Its parts are ${parts.join(", ")}.`,
});

/** The picture or the file of a page, or why there is none. `begin` says of what once the turn has come, and may reject. */
export const pictureOf = async (renderer: Renderer, begin: () => Promise<RenderJob>): Promise<Outcome<Picture>> => {
  const rendered: Rendered | { kind: "failed" } = await renderer.render(begin).catch(failed);
  if (rendered.kind === "picture") return ok(rendered.picture);
  if (rendered.kind !== "busy") return refuse(REFUSALS[rendered.kind]);
  const { retryAfterMs } = rendered;
  return refuse({ error: "RateLimited", message: `Too many renders wait. Wait ${retryAfterMs} ms.`, retryAfterMs });
};
