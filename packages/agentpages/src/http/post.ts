import { isJsonContentType, readRequestBody } from "@modelcontextprotocol/server";
import * as v from "valibot";
import { refusal } from "./refusal.js";

type Answering<T> = (body: T, request: Request) => Response | Promise<Response>;

interface Accepting<T> {
  schema: v.GenericSchema<unknown, T>;
  /** The largest body. */
  maxBytes: number;
}

/**
 * Answers a POST of JSON that a browser made from the origin it posts to. Section 8 of the spec: a request made for
 * a viewer comes from the host's own origin.
 */
export const browserPost =
  <T>({ schema, maxBytes }: Accepting<T>, answer: Answering<T>) =>
  async (request: Request): Promise<Response> => {
    if (request.headers.get("origin") !== new URL(request.url).origin) return refusal(403);
    if (!isJsonContentType(request.headers.get("content-type"))) return refusal(415);
    const body = await readRequestBody(request, maxBytes);
    if (body.tooLarge) return refusal(413);
    const parsed = v.safeParse(v.pipe(v.string(), v.parseJson(), schema), body.text);
    return parsed.success ? answer(parsed.output, request) : refusal(400);
  };
