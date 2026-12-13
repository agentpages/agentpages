import { base64Size } from "../common/bytes.js";
import type { Problem } from "../errors/types.js";
import type { FilesLimits } from "../extension/types.js";

/** The file limit a well-formed `blob` breaks, if any. */
export const fileProblem = ({ blob, limits }: { blob: string; limits: FilesLimits }): Problem | undefined =>
  base64Size(blob) > limits.maxFileBytes
    ? {
        error: "LimitExceeded",
        message: `file of ${base64Size(blob)} bytes is larger than maxFileBytes ${limits.maxFileBytes}`,
      }
    : undefined;
