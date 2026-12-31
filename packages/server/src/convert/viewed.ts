import { fromBase64, RENDER_DEFAULTS } from "@agentpages/protocol";
import { ok, type Outcome, type Refusal, refuse } from "../pipeline/index.js";
import type { Picture, Renderer } from "../ports/renderer.js";
import { absent, pictureOf } from "../render/operations.js";
import { type Asked, type FileMaking, type MadeFile, NO_SHEETS } from "./print.js";

const NOT_MADE: Refusal = { error: "InvalidParams", message: "The view of this page makes no file of this format. Ask for another format." };

const fileOf = ({ data, losses, inspection }: Picture, { mimeType, part }: { mimeType: string; part?: string }): Outcome<MadeFile> => {
  if (losses !== undefined) return ok({ bytes: fromBase64(data), mimeType, losses });
  if (inspection !== undefined) return refuse(part === undefined ? NO_SHEETS : absent(part, inspection));
  return refuse(NOT_MADE);
};

/** Has the view of a page make a file of it in the renderer, in a format that its type declares and no model makes. */
export const madeByView = ({ params: { format, part }, target: page }: Asked, { renderer, mimeType }: { renderer: Renderer; mimeType: string }): FileMaking => {
  const { pageId, url, version } = page.info;
  const job = { ...RENDER_DEFAULTS, pageId, url, version, export: format, ...(part !== undefined && { part }) };
  const make = async (): Promise<Outcome<MadeFile>> => {
    const picture = await pictureOf(renderer, job);
    return picture.ok ? fileOf(picture.value, { mimeType, ...(part !== undefined && { part }) }) : picture;
  };
  return { pageId, isPrint: true, make };
};
