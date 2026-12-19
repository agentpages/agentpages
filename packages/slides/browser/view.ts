import { browserPorts } from "@agentpages/client";
import { mountSlidesView } from "../src/index.js";

void mountSlidesView(document.body, browserPorts());
