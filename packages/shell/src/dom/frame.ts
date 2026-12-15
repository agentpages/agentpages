import { mount, postTo, type StoreLink } from "@agentpages/host";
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
  /** The view this tab is to the others, whatever version of the page it shows. */
  viewId: string;
  capability: Capability;
  /** Whether the page may save files to the viewer's computer. */
  downloads: boolean;
}

const allowed = (permissions: McpUiPermissions, origin: string): string[] => {
  const asked: Record<string, unknown> = { ...permissions };
  return Object.entries(FEATURES)
    .filter(([permission]) => isRecord(asked[permission]))
    .map(([, feature]) => `${feature} ${origin}`);
};

const allowOf = (permissions: McpUiPermissions, src: string): { allow?: string } => {
  const features = allowed(permissions, new URL(src).origin);
  return features.length > 0 ? { allow: features.join("; ") } : {};
};

/**
 * Lets the document the frame starts with go to the view, and gives the frame the focus before that, unless the viewer
 * has it on something else. A browser may refuse a view that takes the focus itself.
 */
const letIn = (frame: HTMLIFrameElement): void => {
  if (document.activeElement === document.body) frame.focus();
  postTo(frame)("open");
};

/** Puts a page into a sandboxed frame on the stage and serves it there. */
export const embedOn =
  (make: Make, { element, downloads, ...serving }: Stage): ShellPorts["embed"] =>
  ({ src, title, version, permissions, access }, on) => {
    const frame = make("iframe", {
      attributes: { title, sandbox: downloads ? `${SANDBOX} allow-downloads` : SANDBOX, referrerpolicy: "no-referrer", ...allowOf(permissions, src), src },
    });
    frame.addEventListener("load", () => { letIn(frame); }, { once: true });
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
