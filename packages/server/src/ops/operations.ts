import type { Capability, HostOperationName, HostOperations, LiveCalls, MethodName, Methods, ViewMethods } from "@agentpages/protocol";
import type { Agent, Visitor } from "../access/principal.js";
import { COMMENTS_HOST_OPERATIONS } from "../comments/operations.js";
import { type FilesMethodHandlers, filesMethods } from "../files/operations.js";
import { identityGet } from "../identity/get.js";
import { liveEdit } from "../live/edit.js";
import { liveRead } from "../live/read.js";
import { PAGES_HOST_OPERATIONS } from "../pages/host.js";
import type { Handler, Shown } from "../pipeline/index.js";
import { type StateMethodHandlers, stateMethods } from "../state/operations.js";

type HostHandlers = {
  readonly [O in HostOperationName]: Handler<HostOperations[O]["params"], HostOperations[O]["result"], Visitor>;
};

type FeatureMethodHandlers = StateMethodHandlers & FilesMethodHandlers & { readonly "agentpages/identity/get": typeof identityGet };

/** The view methods that go to a Store. The others go to a view. */
type StoreMethodName = Exclude<MethodName, keyof ViewMethods>;

type MethodHandlers = {
  readonly [M in Exclude<StoreMethodName, keyof FeatureMethodHandlers>]: Shown<Methods[M]["params"], Methods[M]["result"]>;
} & Partial<FeatureMethodHandlers>;

export const HOST_HANDLERS: HostHandlers = { ...PAGES_HOST_OPERATIONS, ...COMMENTS_HOST_OPERATIONS };

/** The view methods of a Store that advertises `capability`, those of a feature exactly when the Store advertises it. */
export const methodsOf = ({ state, identity, files }: Capability): MethodHandlers => ({
  ...(state && stateMethods(state)),
  ...(files && filesMethods(files)),
  ...(identity && { "agentpages/identity/get": identityGet }),
});

type LiveHandlers = { readonly [C in keyof LiveCalls]: Handler<LiveCalls[C]["params"], LiveCalls[C]["result"], Agent> };

/** How a Store that advertises `state` answers an agent's edits and reads of live documents. */
export const liveHandlersOf = ({ state }: Capability): Partial<LiveHandlers> => (state ? { edit: liveEdit(state), read: liveRead } : {});
