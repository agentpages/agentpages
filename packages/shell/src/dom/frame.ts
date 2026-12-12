import { mount, type StoreLink } from "@agentpages/host";
import type { Capability, McpUiPermissions } from "@agentpages/protocol";
import { isRecord } from "../records.js";
import type { ShellPorts } from "../types.js";
import type { Make } from "./make.js";

/**
 * The browser feature of each permission of MCP Apps.
 *
 * https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx
 */
const FEATURES = {
  camera: "camera",
  microphone: "microphone",
  geolocation: "geolocation",
  clipboardWrite: "clipboard-write",
};

const SANDBOX = "allow-scripts allow-same-origin";

export interface Stage {
  /** Where the frame goes. */
  element: HTMLElement;
  link: StoreLink;
  url: string;
  capability: Capability;
  /** Whether the page may save files to the viewer's computer. */
  downloads: boolean;
}

const allowed = (permissions: McpUiPermissions, origin: string): string[] =>
  Object.entries(FEATURES)
    .filter(([permission]) => isRecord(permissions[permission]))
    .map(([, feature]) => `${feature} ${origin}`);

const allowOf = (permissions: McpUiPermissions, src: string): { allow?: string } => {
  const features = allowed(permissions, new URL(src).origin);
  return features.length > 0 ? { allow: features.join("; ") } : {};
};

/** Puts a page into a sandboxed frame on the stage and serves it there. */
export const embedOn =
  (make: Make, { element, downloads, ...serving }: Stage): ShellPorts["embed"] =>
  ({ src, title, version, permissions, access }, on) => {
    const frame = make("iframe", {
      attributes: { title, sandbox: downloads ? `${SANDBOX} allow-downloads` : SANDBOX, referrerpolicy: "no-referrer", ...allowOf(permissions, src), src },
    });
    element.append(frame);
    const mounted = mount({ ...serving, frame, version, access, on });
    return {
      close: () => mounted.close(),
      remove: () => {
        void mounted.close();
        frame.remove();
      },
    };
  };
