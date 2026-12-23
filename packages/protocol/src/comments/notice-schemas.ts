import * as v from "valibot";
import { DescriptionSchema, IdSchema } from "../common/schemas.js";
import { sealed } from "../common/seal.js";
import type { Schema } from "../common/validate.js";
import { LettersSchema } from "../documents/letters.js";
import type { CommentsCompose, CommentsSelect, ViewThreads } from "./notices.js";

interface NoticeSchemas {
  readonly "agentpages/view/threads": { readonly params: Schema<ViewThreads> };
  readonly "agentpages/comments/compose": { readonly params: Schema<CommentsCompose> };
  readonly "agentpages/comments/select": { readonly params: Schema<CommentsSelect> };
}

/** Section 4.8 of the spec: what a host and a view tell each other of threads. */
export const NOTICE_SCHEMAS: NoticeSchemas = {
  "agentpages/view/threads": { params: sealed(v.object({ open: v.array(v.string()), selected: v.exactOptional(v.string()), tab: v.exactOptional(IdSchema) })) },
  "agentpages/comments/compose": { params: sealed(v.object({ anchor: LettersSchema, tab: v.exactOptional(IdSchema), quote: DescriptionSchema })) },
  "agentpages/comments/select": { params: sealed(v.object({ threadId: IdSchema })) },
};
