import { type Capability, type HostOperationName, type HostOperations, type MethodName, type Methods, PROSE, type ViewMethods } from "@agentpages/protocol";
import type { Visitor } from "../access/principal.js";
import { COMMENTS_HOST_OPERATIONS } from "../comments/operations.js";
import { type ConvertMethodHandlers, convertMethods } from "../convert/operations.js";
import { type FilesMethodHandlers, filesMethods } from "../files/operations.js";
import { identityGet } from "../identity/get.js";
import { PAGES_HOST_OPERATIONS } from "../pages/host.js";
import type { Handler, Shown } from "../pipeline/index.js";
import { type StateMethodHandlers, stateMethods } from "../state/operations.js";

/** Methods of later units, and the requests that go to a view and never to a Store. */
type MethodNotYet = keyof ViewMethods;

type Always = Exclude<MethodName, MethodNotYet | keyof StateMethodHandlers | keyof FilesMethodHandlers | keyof ConvertMethodHandlers | "agentpages/identity/get">;

type HostHandlers = {
  readonly [O in HostOperationName]: Handler<HostOperations[O]["params"], HostOperations[O]["result"], Visitor>;
};

type MethodHandlers = {
  readonly [M in Always]: Shown<Methods[M]["params"], Methods[M]["result"]>;
} & Partial<StateMethodHandlers> &
  Partial<FilesMethodHandlers> &
  Partial<ConvertMethodHandlers> & { readonly "agentpages/identity/get"?: typeof identityGet };

export const HOST_HANDLERS: HostHandlers = { ...PAGES_HOST_OPERATIONS, ...COMMENTS_HOST_OPERATIONS };

/** The view methods of a Store that advertises `capability`, those of a feature exactly when the Store advertises it. */
export const methodsOf = ({ state, identity, files }: Capability): MethodHandlers => ({
  ...(state && stateMethods(state)),
  ...(files && filesMethods(files)),
  ...(files && state?.models.includes(PROSE) === true && convertMethods({ state, files })),
  ...(identity && { "agentpages/identity/get": identityGet }),
});
