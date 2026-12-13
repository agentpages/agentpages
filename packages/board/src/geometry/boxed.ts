import type { BoardBox } from "@agentpages/protocol";
import type { BoardPicture, BoardShape, BoardSticky, BoardText } from "../elements/types.js";

/** An element that has a box of its own. A line can be bound to it. */
export type BoxedElement = BoardSticky | BoardText | BoardShape | BoardPicture;

export const ownBox = ({ at: [x, y], size: [w, h] }: BoxedElement): BoardBox => ({ x, y, w, h });
