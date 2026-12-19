import { type PropertyFault, unknownFault, valueFault } from "@agentpages/things";
import { STYLES, type StyleName } from "./styles.js";

/** Whether a property is one of a look. */
export const isStyleName = (name: string): name is StyleName => Object.hasOwn(STYLES, name);

/** What is wrong with a property of a look and its value, if anything. */
export const styleFault = (name: string, value: unknown): PropertyFault | undefined =>
  isStyleName(name) ? valueFault({ code: "style_value", rule: STYLES[name] }, [name, value]) : unknownFault({ code: "style_unknown", names: Object.keys(STYLES) }, [name, value]);
