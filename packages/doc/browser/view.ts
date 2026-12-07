import { browserPorts } from "@agentpages/client";
import { mountDocView } from "../src/index.js";

void mountDocView(document.body, browserPorts());
