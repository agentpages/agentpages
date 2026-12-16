import { type Capability, type FramesMethods, type MethodName, type Methods, PROSE, type ViewMethods } from "@agentpages/protocol";
import type { Exporting } from "../convert/convert.js";
import { type ConvertMethodHandlers, convertMethods, type DownloadMethodHandlers } from "../convert/operations.js";
import { type FilesMethodHandlers, filesMethods } from "../files/operations.js";
import { identityGet } from "../identity/get.js";
import type { Shown } from "../pipeline/index.js";
import { type StateMethodHandlers, stateMethods } from "../state/operations.js";

type FeatureMethodHandlers = StateMethodHandlers & FilesMethodHandlers & ConvertMethodHandlers & DownloadMethodHandlers & { readonly "agentpages/identity/get": typeof identityGet };

/** The view methods that go to a Store. The others go to a view, or are answered by the host itself. */
type StoreMethodName = Exclude<MethodName, keyof ViewMethods | keyof FramesMethods>;

type MethodHandlers = {
  readonly [M in Exclude<StoreMethodName, keyof FeatureMethodHandlers>]: Shown<Methods[M]["params"], Methods[M]["result"]>;
} & Partial<FeatureMethodHandlers>;

/** The view methods of a Store that advertises `capability`, those of a feature exactly when the Store advertises it. */
export const methodsOf = ({ state, identity, files }: Capability, making: Omit<Exporting, "limits">): MethodHandlers => ({
  ...(state && stateMethods(state)),
  ...(files && filesMethods(files)),
  ...(files && state?.models.includes(PROSE) === true && convertMethods({ state, files, ...making })),
  ...(identity && { "agentpages/identity/get": identityGet }),
});
