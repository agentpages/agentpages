import type { Capability, FramesMethods, HostOperationName, HostOperations, MethodName, Methods, ViewMethods } from "@agentpages/protocol";
import type { Visitor } from "../access/principal.js";
import { COMMENTS_HOST_OPERATIONS } from "../comments/operations.js";
import { type FilesMethodHandlers, filesMethods } from "../files/operations.js";
import { identityGet } from "../identity/get.js";
import { PAGES_HOST_OPERATIONS } from "../pages/host.js";
import type { Handler, Shown } from "../pipeline/index.js";
import { type StateMethodHandlers, stateMethods } from "../state/operations.js";

/** The requests that go to a view, and those its host answers itself: neither reaches a Store. */
type MethodNotYet = keyof ViewMethods | keyof FramesMethods;

type Always = Exclude<MethodName, MethodNotYet | keyof StateMethodHandlers | keyof FilesMethodHandlers | "agentpages/identity/get">;

type HostHandlers = {
  readonly [O in HostOperationName]: Handler<HostOperations[O]["params"], HostOperations[O]["result"], Visitor>;
};

type MethodHandlers = {
  readonly [M in Always]: Shown<Methods[M]["params"], Methods[M]["result"]>;
} & Partial<StateMethodHandlers> &
  Partial<FilesMethodHandlers> & { readonly "agentpages/identity/get"?: typeof identityGet };

export const HOST_HANDLERS: HostHandlers = { ...PAGES_HOST_OPERATIONS, ...COMMENTS_HOST_OPERATIONS };

/** The view methods of a Store that advertises `capability`, those of a feature exactly when the Store advertises it. */
export const methodsOf = ({ state, identity, files }: Capability): MethodHandlers => ({
  ...(state && stateMethods(state)),
  ...(files && filesMethods(files)),
  ...(identity && { "agentpages/identity/get": identityGet }),
});
