import * as v from "valibot";
import { idOf, ofPage, OpIdSchema } from "../common/inputs.js";
import { WRITTEN_PATTERN } from "../common/patterns.js";
import {
  BodySchema,
  CountSchema,
  DescriptionSchema,
  IdSchema,
  type Optional,
  pagingEntries,
  type Raw,
  TimestampSchema,
  told,
  UuidSchema,
} from "../common/schemas.js";
import { ViewerSchema } from "../identity/schemas.js";
import type { CommentsListResult, CommentsTools } from "./tools.js";
import type { Thread } from "./types.js";

const StatusSchema: Raw<Thread["status"]> = v.picklist(["open", "resolved"]);

export const ThreadSchema: Raw<Thread> = v.object({
  id: IdSchema,
  pageId: UuidSchema,
  version: CountSchema,
  quote: v.exactOptional(DescriptionSchema),
  status: StatusSchema,
  entries: v.pipe(
    v.array(
      v.object({ id: IdSchema, author: v.nullable(ViewerSchema), body: BodySchema, createdAt: TimestampSchema }),
    ),
    v.minLength(1),
  ),
});

interface CommentsEntries {
  readonly comments_list: { status: Optional<Thread["status"]> } & typeof pagingEntries;
  readonly comments_reply: { opId: Raw<string>; threadId: Raw<string>; body: Raw<string> };
  readonly comments_resolve: { opId: Raw<string>; threadId: Raw<string> };
}

const ThreadIdSchema: Raw<string> = idOf("the id of a thread, as comments_list returns it");

/** The entries of the params of each comments tool, without the page they name. */
export const COMMENTS_ENTRIES: CommentsEntries = {
  comments_list: { status: v.exactOptional(StatusSchema), ...pagingEntries },
  comments_reply: { opId: OpIdSchema, threadId: ThreadIdSchema, body: BodySchema },
  comments_resolve: { opId: OpIdSchema, threadId: ThreadIdSchema },
};

export const ThreadsSchema: Raw<CommentsListResult> = v.object({
  threads: v.array(ThreadSchema),
  nextCursor: v.exactOptional(v.string()),
});

const WrittenSchema: Raw<string> = told(v.pipe(v.string(), v.regex(WRITTEN_PATTERN)), "your reply: text of 1 to 65536 characters");

export const COMMENTS_TOOL_PARAMS: { readonly [T in keyof CommentsTools]: Raw<CommentsTools[T]["params"]> } = {
  comments_list: ofPage(COMMENTS_ENTRIES.comments_list),
  comments_reply: ofPage({ ...COMMENTS_ENTRIES.comments_reply, body: WrittenSchema }),
  comments_resolve: ofPage(COMMENTS_ENTRIES.comments_resolve),
};
