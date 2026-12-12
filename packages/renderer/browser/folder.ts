import { tmpdir } from "node:os";
import { join } from "node:path";

/** Where the process of a render writes. */
export const folderOf = (pid: number | undefined): string => join(tmpdir(), `agentpages-render-${pid}`);
