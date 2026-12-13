import { mount, type Mounted, type StoreLink } from "@agentpages/host";
import type { Capability, McpUiPermissions } from "@agentpages/protocol";
import { isRecord } from "../records.js";
import type { Embedded, Framed } from "../types.js";
import type { Make } from "./make.js";

/**
 * The browser feature of each permission of MCP Apps, and of `fullscreen` (PAGES-23).
 *
 * https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx
 */
const FEATURES = {
  camera: "camera",
  microphone: "microphone",
  geolocation: "geolocation",
  clipboardWrite: "clipboard-write",
  fullscreen: "fullscreen",
};

const SANDBOX = "allow-scripts allow-same-origin";

export interface Stage {
  /** Where the frame goes. */
  element: HTMLElement;
  link: StoreLink;
  url: string;
  capability: Capability;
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

type OnEvent = Parameters<typeof mount>[0]["on"];

/** Puts a page into a sandboxed frame on the stage and serves it there. */
export const embedOn =
  (make: Make, { element, ...serving }: Stage) =>
  ({ src, title, version, permissions, access }: Framed, on: OnEvent): Embedded & Pick<Mounted, "inspect" | "print"> => {
    const frame = make("iframe", {
      attributes: { title, sandbox: SANDBOX, referrerpolicy: "no-referrer", ...allowOf(permissions, src), src },
    });
    element.append(frame);
    const mounted = mount({ ...serving, frame, version, access, on });
    return {
      inspect: (parts) => mounted.inspect(parts),
      print: (asked) => mounted.print(asked),
      close: () => mounted.close(),
      remove: () => {
        void mounted.close();
        frame.remove();
      },
    };
  };
