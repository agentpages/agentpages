import { type ClientPorts, connect } from "@agentpages/client";
import { MAIN } from "@agentpages/protocol";
import { scriptsOriginOf } from "../type/scripts-origin.js";
import { mountDocEditor } from "./editor.js";

const sayItFailed = (element: Element): void => {
  const message = element.ownerDocument.createElement("p");
  message.setAttribute("role", "alert");
  message.textContent = "This document could not be opened. Reload the page to try again.";
  element.append(message);
};

/** The view of the type `doc`, on the page that `docType` makes: connects to the host and fills an element with the editor, or says that it cannot. */
export const mountDocView = async (element: Element, ports: ClientPorts): Promise<void> => {
  const scriptsOrigin = scriptsOriginOf(element.ownerDocument);
  const [connected] = await Promise.allSettled([connect(ports)]);
  if (connected.status === "rejected" || connected.value.state === undefined) {
    sayItFailed(element);
    return;
  }
  const { state, capability, openLink, threads, identity, files, frames } = connected.value;
  const first = element.ownerDocument.location.hash.slice(1) || MAIN;
  mountDocEditor(element, { ...ports, scriptsOrigin, state, access: capability.access, openLink: (url) => void openLink?.(url), first, threads, ...(identity && { identity }), ...(files && { files }), ...(frames && { frames }) });
};
