import { base64Size } from "../common/bytes.js";
import type { Problem } from "../errors/types.js";
import type { FilesLimits } from "../extension/types.js";

/** The file limit a well-formed `blob` breaks, if any. */
export const fileProblem = ({ blob, limits }: { blob: string; limits: FilesLimits }): Problem | undefined =>
  base64Size(blob) > limits.maxFileBytes
    ? {
        error: "LimitExceeded",
        message: `blob: the file has ${base64Size(blob)} bytes, and a file may have at most ${limits.maxFileBytes}. Send a smaller one, or split it.`,
      }
    : undefined;
