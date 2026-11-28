import type { ProposedChild, Task, TaskNode } from "./types";

export const MAX_DEPTH = 4;

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function makeNodes(children: ProposedChild[], parent: string | null): TaskNode[] {
  return children.map((c) => ({
    id: newId(),
    parent,
    title: c.title,
    kind: c.kind,
    minutes: c.minutes,
    doneWhen: c.done_when,
    children: [],
    done: false,
  }));
}

/** Titles from the top sub-goal down to this node. */
export function pathTo(task: Task, id: string): string[] {
  const out: string[] = [];
  let cur: TaskNode | undefined = task.nodes[id];
  while (cur) {
    out.unshift(cur.title);
    cur = cur.parent ? task.nodes[cur.parent] : undefined;
  }
  return out;
}

export function siblingsOf(task: Task, id: string): string[] {
  const node = task.nodes[id];
  const ids = node.parent ? task.nodes[node.parent].children : task.rootChildren;
  return ids.filter((s) => s !== id).map((s) => task.nodes[s].title);
}

export interface NextStep {
  node: TaskNode;
  /** A sub-goal that has not been broken down yet. */
  needsExpand: boolean;
}

/** Depth-first: the first unfinished action, or the first unexpanded sub-goal in the way. */
export function nextStep(task: Task, ids: string[] = task.rootChildren): NextStep | null {
  for (const id of ids) {
    const n = task.nodes[id];
    if (!n || n.done) continue;
    if (n.kind === "action") return { node: n, needsExpand: false };
    if (n.children.length === 0) return { node: n, needsExpand: true };
    const inner = nextStep(task, n.children);
    if (inner) return inner;
  }
  return null;
}

/** Returns a copy with the children attached under `parentId` (which becomes a sub-goal). */
export function attachChildren(task: Task, parentId: string, children: ProposedChild[]): Task {
  const nodes = { ...task.nodes };
  const created = makeNodes(children, parentId);
  for (const c of created) nodes[c.id] = c;
  nodes[parentId] = { ...nodes[parentId], kind: "subgoal", children: created.map((c) => c.id) };
  return { ...task, nodes, updatedAt: Date.now() };
}

/** Marks a node done and closes any parents whose children are now all done. */
export function completeNode(task: Task, id: string): Task {
  const nodes = { ...task.nodes };
  nodes[id] = { ...nodes[id], done: true };
  let parentId = nodes[id].parent;
  while (parentId) {
    const p = nodes[parentId];
    if (!p.children.every((c) => nodes[c].done)) break;
    nodes[parentId] = { ...p, done: true };
    parentId = p.parent;
  }
  const next: Task = { ...task, nodes, stepsDone: task.stepsDone + 1, updatedAt: Date.now() };
  if (!nextStep(next)) next.status = "done";
  return next;
}

export function renameNode(task: Task, id: string, title: string): Task {
  return { ...task, nodes: { ...task.nodes, [id]: { ...task.nodes[id], title } }, updatedAt: Date.now() };
}

/** Removes a node (and its subtree), then closes parents that are now complete. */
export function removeNode(task: Task, id: string): Task {
  const nodes = { ...task.nodes };
  const drop = (nid: string) => {
    for (const c of nodes[nid].children) drop(c);
    delete nodes[nid];
  };
  const parentId = nodes[id].parent;
  drop(id);
  let rootChildren = task.rootChildren;
  if (parentId) {
    const p = nodes[parentId];
    const children = p.children.filter((c) => c !== id);
    // An emptied sub-goal is treated as finished rather than re-expanded.
    nodes[parentId] = { ...p, children, done: children.length === 0 || children.every((c) => nodes[c].done) };
  } else {
    rootChildren = rootChildren.filter((c) => c !== id);
  }
  const next: Task = { ...task, nodes, rootChildren, updatedAt: Date.now() };
  if (!nextStep(next)) next.status = "done";
  return next;
}

export function depthOf(task: Task, id: string): number {
  return pathTo(task, id).length;
}
