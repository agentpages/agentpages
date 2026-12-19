import { agentOf, type Server } from "./app.ts";

export const instructionsIn = async (server: Server): Promise<string> => String((await agentOf(server)).getInstructions());

/** The topics that the instructions offer of a type: `topic` before something, on the line that names it. */
export const offered = (instructions: string, typeId: string): string[] => {
  const line = instructions.split("\n").find((text) => text.startsWith(`\`types_guide\` of \`${typeId}\``)) ?? "";
  return [...line.matchAll(/`(\w+)` before/gu)].map(([, topic = ""]) => topic);
};
