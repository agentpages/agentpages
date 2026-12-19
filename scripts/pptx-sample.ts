import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { writePptx } from "@agentpages/pptx";
import { sample } from "../tests/support/pptx.ts";

const folder = process.env.PPTX_SAMPLE;
if (folder !== undefined && folder !== "") {
  const { bytes } = await writePptx(sample);
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, "survey.pptx"), bytes);
}
