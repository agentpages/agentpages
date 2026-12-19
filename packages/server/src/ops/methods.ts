import { type Capability, type FramesMethods, type MethodName, type Methods, PROSE, type ViewMethods } from "@agentpages/protocol";
import type { Exporting } from "../convert/convert.js";
import { type ConvertMethodHandlers, type DownloadMethodHandlers, exportMethods, importMethods } from "../convert/operations.js";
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

/** Files of pages where the Store has files and state, and tabs of documents made of files where it has their model too. */
const convertingOf = ({ state, files }: Capability, making: Omit<Exporting, "limits">): Partial<ConvertMethodHandlers & DownloadMethodHandlers> =>
  files && state ? { ...exportMethods({ files, ...making }), ...(state.models.includes(PROSE) && importMethods(state)) } : {};

/** The view methods of a Store that advertises `capability`, those of a feature exactly when the Store advertises it. */
export const methodsOf = (capability: Capability, making: Omit<Exporting, "limits">): MethodHandlers => {
  const { state, identity, files } = capability;
  return {
    ...(state && stateMethods(state)),
    ...(files && filesMethods(files)),
    ...convertingOf(capability, making),
    ...(identity && { "agentpages/identity/get": identityGet }),
  };
};
