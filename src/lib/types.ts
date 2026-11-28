export type NodeKind = "action" | "subgoal";

export interface TaskNode {
  id: string;
  parent: string | null; // null = direct child of the goal
  title: string;
  kind: NodeKind;
  minutes: number;
  doneWhen: string;
  children: string[];
  done: boolean;
}

export type TaskStatus = "active" | "parked" | "done";

export interface Task {
  id: string;
  input: string; // what the user typed
  goal: string; // top of the pyramid, phrased as an outcome
  nodes: Record<string, TaskNode>;
  rootChildren: string[];
  status: TaskStatus;
  stepsDone: number;
  createdAt: number;
  updatedAt: number;
}

/** One child as returned by the breakdown API. */
export interface ProposedChild {
  title: string;
  kind: NodeKind;
  minutes: number;
  done_when: string;
}

export type BreakdownMode = "start" | "expand" | "split";

export interface BreakdownRequest {
  mode: BreakdownMode;
  task: string;
  goal?: string;
  /** Titles from the goal down to the node being broken down (excluding goal). */
  path?: string[];
  /** Titles of the node's siblings, to keep the grouping MECE. */
  siblings?: string[];
  /** True when the tree is deep enough that children must all be actions. */
  actionsOnly?: boolean;
}

export interface BreakdownResponse {
  goal: string;
  crisis: boolean;
  children: ProposedChild[];
}
