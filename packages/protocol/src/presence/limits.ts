import { utf8Length } from "../common/bytes.js";
import type { JsonObject } from "../common/types.js";
import type { Problem } from "../errors/types.js";
import type { PresenceLimits } from "../extension/types.js";

/** The limit that the `data` of a view breaks, if any. */
export const presenceProblem = ({ data, limits: { maxDataBytes } }: { data: JsonObject; limits: PresenceLimits }): Problem | undefined => {
  const bytes = utf8Length(JSON.stringify(data));
  return bytes > maxDataBytes ? { error: "LimitExceeded", message: `data of ${bytes} bytes is larger than maxDataBytes ${maxDataBytes}` } : undefined;
};
