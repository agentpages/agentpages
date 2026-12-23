import * as v from "valibot";
import { idOf, ofPage, OpIdSchema } from "../common/inputs.js";
import { WRITTEN_PATTERN } from "../common/patterns.js";
import {
  BodySchema,
  CountSchema,
  described,
  DescriptionSchema,
  IdSchema,
  type Optional,
  pagingEntries,
  type Raw,
  TimestampSchema,
  told,
  UuidSchema,
} from "../common/schemas.js";
import { AnchorSchema, TabSchema } from "../documents/targets.js";
import type { DocAnchor } from "../documents/types.js";
import { ViewerSchema } from "../identity/schemas.js";
import type { CommentsListResult, CommentsTools } from "./tools.js";
import type { Reaction, Thread } from "./types.js";
import { REACTIONS } from "../documents/values.js";

const StatusSchema: Raw<Thread["status"]> = v.picklist(["open", "resolved"]);

const ToSchema: Raw<"agent"> = v.literal("agent");

const EmojiSchema: Raw<Reaction["emoji"]> = v.picklist(REACTIONS);

const EntrySchema = v.object({
  id: IdSchema,
  author: v.nullable(ViewerSchema),
  body: BodySchema,
  createdAt: TimestampSchema,
  reactions: v.exactOptional(v.array(v.object({ emoji: EmojiSchema, by: v.pipe(v.array(v.nullable(ViewerSchema)), v.minLength(1)) }))),
});

export const ThreadSchema: Raw<Thread> = v.object({
  id: IdSchema,
  pageId: UuidSchema,
  version: CountSchema,
  quote: v.exactOptional(DescriptionSchema),
  anchor: v.exactOptional(v.object({ collection: IdSchema, id: IdSchema })),
  words: v.exactOptional(v.string()),
  status: StatusSchema,
  to: v.exactOptional(ToSchema),
  seq: CountSchema,
  entries: v.pipe(v.array(EntrySchema), v.minLength(1)),
});

type Named = { opId: Raw<string>; threadId: Raw<string> };

interface CommentsEntries {
  readonly comments_start: { opId: Raw<string>; body: Raw<string>; quote: Optional<string>; tab: Optional<string>; anchor: Optional<DocAnchor> };
  readonly comments_list: { status: Optional<Thread["status"]>; to: Optional<"agent">; since: Optional<number> } & typeof pagingEntries;
  readonly comments_reply: Named & { body: Raw<string> };
  readonly comments_resolve: Named;
  readonly comments_reopen: Named;
  readonly comments_react: Named & { entryId: Raw<string>; emoji: Raw<Reaction["emoji"]> };
}

const CommentedTabSchema: Raw<string> = described(TabSchema, "The tab that `anchor` is in. Without it, the first, `main`.");

const ThreadIdSchema: Raw<string> = idOf("the id of a thread, as comments_list returns it");

const named: Named = { opId: OpIdSchema, threadId: ThreadIdSchema };

/** The entries of the params of each comments tool, without the page they name. */
export const COMMENTS_ENTRIES: CommentsEntries = {
  comments_start: { opId: OpIdSchema, body: BodySchema, quote: v.exactOptional(DescriptionSchema), tab: v.exactOptional(CommentedTabSchema), anchor: v.exactOptional(AnchorSchema) },
  comments_list: { status: v.exactOptional(StatusSchema), to: v.exactOptional(ToSchema), since: v.exactOptional(CountSchema), ...pagingEntries },
  comments_reply: { ...named, body: BodySchema },
  comments_resolve: named,
  comments_reopen: named,
  comments_react: { ...named, entryId: idOf("the id of an entry of the thread, as comments_list returns it"), emoji: EmojiSchema },
};

/** What a viewer's comment adds: sending its thread to the agent. */
export const SENDING: { to: Optional<"agent"> } = { to: v.exactOptional(ToSchema) };

export const ThreadsSchema: Raw<CommentsListResult> = v.object({
  threads: v.array(ThreadSchema),
  seq: CountSchema,
  nextCursor: v.exactOptional(v.string()),
});

const WrittenSchema: Raw<string> = told(v.pipe(v.string(), v.regex(WRITTEN_PATTERN)), "your reply: text of 1 to 65536 characters");

export const COMMENTS_TOOL_PARAMS: { readonly [T in keyof CommentsTools]: Raw<CommentsTools[T]["params"]> } = {
  comments_start: ofPage({ ...COMMENTS_ENTRIES.comments_start, body: WrittenSchema }),
  comments_list: ofPage(COMMENTS_ENTRIES.comments_list),
  comments_reply: ofPage({ ...COMMENTS_ENTRIES.comments_reply, body: WrittenSchema }),
  comments_resolve: ofPage(COMMENTS_ENTRIES.comments_resolve),
  comments_reopen: ofPage(COMMENTS_ENTRIES.comments_reopen),
  comments_react: ofPage(COMMENTS_ENTRIES.comments_react),
};
