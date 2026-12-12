import { type ClientPorts, connect } from "@agentpages/client";
import { mountDocEditor } from "./editor.js";

const sayItFailed = (element: Element): void => {
  const message = element.ownerDocument.createElement("p");
  message.setAttribute("role", "alert");
  message.textContent = "This document could not be opened. Reload the page to try again.";
  element.append(message);
};

/** The view of the type `doc`: connects to the host and fills an element with the editor, or says that it cannot. */
export const mountDocView = async (element: Element, ports: ClientPorts): Promise<void> => {
  const client = await connect(ports).catch(() => null);
  const limits = client?.capability.state;
  if (client?.state === undefined || limits === undefined) {
    sayItFailed(element);
    return;
  }
  const { state, capability, openLink, files, frames } = client;
  mountDocEditor(element, { ...ports, state, access: capability.access, maxUpdateBytes: limits.maxUpdateBytes, openLink: (url) => void openLink?.(url), ...(files && { files }), ...(frames && { frames }) });
};
