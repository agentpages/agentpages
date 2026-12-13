import type { JsonObject } from "../common/types.js";

/** A view of a page that is open now, as the others see it. The Store says `key` and `name`, and `data` is whatever the view set. */
export interface Present<T = JsonObject> {
  key: string;
  name: string;
  data: T;
}

/** What a Store tells a host of the other views of the page it shows. */
export interface Here {
  /** Stands for this answer. The Store holds the next request until it has another. */
  mark: string;
  others: Present[];
  /** Whether the Store has what the view set. */
  isSet: boolean;
  /** How long the host waits between two sets, and between two requests that bring presence alone. */
  nextMs: number;
}

/** The params of `agentpages/presence/set`. */
export interface PresenceSetParams {
  data: JsonObject;
}

/** The params of `agentpages/presence/others`. */
export interface PresenceOthersParams {
  others: Present[];
}
