export type Scope = "page" | "viewer";

export type Actor = { kind: "viewer"; id: string } | { kind: "anonymous" } | { kind: "agent" };

export interface Document {
  collection: string;
  id: string;
  data: Record<string, unknown>;
  revision: number;
  updatedAt: string;
  updatedBy: Actor;
  /** The state of a live document, in a list that was asked for states. */
  state?: string;
}

export type Op =
  | { op: "put"; collection: string; id: string; data: Record<string, unknown>; ifRevision?: number }
  | { op: "delete"; collection: string; id: string; ifRevision?: number }
  | { op: "merge"; collection: string; id: string; update: string }
  | { op: "restore"; collection: string; id: string; revision: number; ifRevision: number };

export interface Change {
  collection: string;
  id: string;
  revision: number;
  document: Document | null;
  update?: string;
  notices?: string[];
}

export interface Commit {
  seq: number;
  opId: string;
  at: string;
  by: Actor;
  changes: Change[];
}

export interface Revision {
  revision: number;
  at: string;
  by: Actor;
  deleted: boolean;
}

export interface Committed {
  scope: Scope;
  commit: Commit;
}
