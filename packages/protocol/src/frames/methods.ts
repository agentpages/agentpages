import type { PageInfo } from "../pages/types.js";

export interface FramesOpenParams {
  /** The link of the page to show. */
  url: string;
}

export interface FramesOpenResult {
  /** What names the frame in `agentpages/frames/send` and `agentpages/frames/receive`. */
  frame: string;
  /** Where the frame loads the page from, for the next minute. */
  src: string;
  title: string;
  access: PageInfo["access"];
}

/** A message of the view in a frame, or to it. */
export interface FrameMessage {
  frame: string;
  message: unknown;
}

export interface FramesMethods {
  "agentpages/frames/open": { params: FramesOpenParams; result: FramesOpenResult };
}
