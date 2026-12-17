import type { ExchangeSchemas, Schema } from "../common/validate.js";
import { NOTICE_SCHEMAS } from "../comments/notice-schemas.js";
import { CONVERT_METHOD_SCHEMAS, DOWNLOAD_METHOD_SCHEMAS } from "../convert/schemas.js";
import { FILES_METHOD_SCHEMAS } from "../files/schemas.js";
import { FrameMessageSchema, FRAMES_METHOD_SCHEMAS } from "../frames/schemas.js";
import { IDENTITY_METHOD_SCHEMAS } from "../identity/schemas.js";
import { PresenceOthersSchema, PresenceSetSchema } from "../presence/schemas.js";
import { CommittedSchema, STATE_METHOD_SCHEMAS } from "../state/schemas.js";
import { VIEW_METHOD_SCHEMAS } from "../view/schemas.js";
import type { Methods, NotificationName, Notifications } from "./methods.js";

export const METHOD_SCHEMAS: ExchangeSchemas<Methods> = {
  ...STATE_METHOD_SCHEMAS,
  ...IDENTITY_METHOD_SCHEMAS,
  ...FILES_METHOD_SCHEMAS,
  ...CONVERT_METHOD_SCHEMAS,
  ...DOWNLOAD_METHOD_SCHEMAS,
  ...VIEW_METHOD_SCHEMAS,
  ...FRAMES_METHOD_SCHEMAS,
};

export const NOTIFICATION_SCHEMAS: {
  readonly [N in NotificationName]: { readonly params: Schema<Notifications[N]["params"]> };
} = {
  "agentpages/state/committed": { params: CommittedSchema },
  "agentpages/frames/send": { params: FrameMessageSchema },
  "agentpages/frames/receive": { params: FrameMessageSchema },
  ...NOTICE_SCHEMAS,
  "agentpages/presence/set": { params: PresenceSetSchema },
  "agentpages/presence/others": { params: PresenceOthersSchema },
};
