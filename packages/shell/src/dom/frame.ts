import { type FrameOpening, mount } from "@agentpages/host";
import type { Capability, McpUiPermissions } from "@agentpages/protocol";
import { isRecord } from "../records.js";
import { readOpened } from "../machine/opened.js";
import type { ShellLink, ShellPorts } from "../types.js";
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
  link: ShellLink;
  url: string;
  capability: Capability;
  id: () => string;
}

const FAILURES: ReadonlyMap<string, Extract<FrameOpening, { error: string }>> = new Map([
  ["not-found", { error: "NotFound" }],
  ["private", { error: "Forbidden" }],
]);

/** Opens a page by its link for the viewer, to be shown in a frame of the view at `within`, the origin of its frame. */
const opener =
  ({ link, url, id }: Pick<Stage, "link" | "url" | "id">, within: string) =>
  async (embedded: string): Promise<FrameOpening> => {
    const opened = readOpened(await link.open({ url: embedded, requestId: id(), within }), url);
    return typeof opened === "string" ? (FAILURES.get(opened) ?? { error: "Unavailable" }) : { page: opened.page, access: opened.access, src: opened.src };
  };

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
  (make: Make, { element, id, ...serving }: Stage): ShellPorts["embed"] =>
  ({ src, title, version, permissions, access }, on) => {
    const frame = make("iframe", {
      attributes: { title, sandbox: SANDBOX, referrerpolicy: "no-referrer", ...allowOf(permissions, src), src },
    });
    element.append(frame);
    const mounted = mount({ ...serving, frame, version, access, on, open: opener({ ...serving, id }, new URL(src).origin) });
    return {
      close: () => mounted.close(),
      remove: () => {
        void mounted.close();
        frame.remove();
      },
    };
  };
