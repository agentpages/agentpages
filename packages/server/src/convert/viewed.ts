import { fromBase64, RENDER_DEFAULTS } from "@agentpages/protocol";
import { ok, type Outcome, type Refusal, refuse } from "../pipeline/index.js";
import type { Picture, Renderer } from "../ports/renderer.js";
import { pictureOf } from "../render/operations.js";
import type { Asked, FileMaking, MadeFile } from "./print.js";

const NOT_MADE: Refusal = { error: "Unavailable", message: "The view of this page made no file of it: it took too long, or the page has no such part. Check `part`, and repeat the call." };

const fileOf = ({ data, losses }: Picture, mimeType: string): Outcome<MadeFile> =>
  losses === undefined ? refuse(NOT_MADE) : ok({ bytes: fromBase64(data), mimeType, losses });

/** Has the view of a page make a file of it in the renderer, in a format that its type declares and no model makes. */
export const madeByView = ({ params: { format, part }, target: page }: Asked, { renderer, mimeType }: { renderer: Renderer; mimeType: string }): FileMaking => {
  const { pageId, url, version } = page.info;
  const job = { ...RENDER_DEFAULTS, pageId, url, version, export: format, ...(part !== undefined && { part }) };
  const make = async (): Promise<Outcome<MadeFile>> => {
    const picture = await pictureOf(renderer, job);
    return picture.ok ? fileOf(picture.value, mimeType) : picture;
  };
  return { pageId, isPrint: true, make };
};
