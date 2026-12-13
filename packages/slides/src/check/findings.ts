import { MAX_FINDINGS, type PartReport } from "@agentpages/protocol";
import { elementsIn } from "./read.js";
import { faultsOf } from "./rules.js";
import { sheetOf } from "./sheet.js";

/** What looks wrong on a slide that is drawn. */
export const findingsOn = (section: HTMLElement): Pick<PartReport, "findings" | "truncated"> => {
  const sheet = sheetOf(section);
  const findings = faultsOf({ sheet, elements: elementsIn(sheet) });
  return { findings: findings.slice(0, MAX_FINDINGS), truncated: findings.length > MAX_FINDINGS };
};
