export const PROTOCOL_VERSION = "0.1";

export const EXTENSION_ID = "io.github.agentpages/agentpages";

export const FEATURES = ["state", "identity", "files", "presence", "render", "frames"] as const;

export type Feature = (typeof FEATURES)[number];

export const isFeature = (value: string): value is Feature => FEATURES.some((feature) => feature === value);
