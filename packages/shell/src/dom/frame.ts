import { type FrameOpening, type HostEvent, mount, type Mounted, postTo } from "@agentpages/host";
import type { Capability, McpUiPermissions } from "@agentpages/protocol";
import { isRecord } from "../records.js";
import { readOpened } from "../machine/opened.js";
import type { Embedded, Framed, ShellLink } from "../types.js";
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

/** What a host asks of the view of a page that is rendered. */
export type RenderView = Pick<Mounted, "inspect" | "print" | "export">;

export interface Stage {
  /** Where the frame goes. */
  element: HTMLElement;
  link: ShellLink;
  url: string;
  /** The view this tab is to the others, whatever version of the page it shows. */
  viewId: string;
  capability: Capability;
  /** Whether the page may save files to the viewer's computer. */
  downloads: boolean;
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
  (make: Make, { element, id, downloads, ...serving }: Stage) =>
  ({ src, title, version, permissions, access }: Framed, on: (event: HostEvent) => void): Embedded & RenderView => {
    const frame = make("iframe", {
      attributes: { title, sandbox: downloads ? `${SANDBOX} allow-downloads` : SANDBOX, referrerpolicy: "no-referrer", ...allowOf(permissions, src), src },
    });
    frame.addEventListener("load", () => { letIn(frame); }, { once: true });
    element.append(frame);
    const mounted = mount({ ...serving, frame, version, access, on, open: opener({ ...serving, id }, new URL(src).origin) });
    return {
      inspect: (parts) => mounted.inspect(parts),
      print: (asked) => mounted.print(asked),
      export: (asked) => mounted.export(asked),
      close: () => mounted.close(),
      remove: () => {
        void mounted.close();
        frame.remove();
      },
    };
  };
