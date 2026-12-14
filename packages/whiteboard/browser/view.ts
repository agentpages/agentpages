import { browserPorts } from "@agentpages/client";
import { mountWhiteboardView } from "../src/index.js";

void mountWhiteboardView(document.body, browserPorts());
