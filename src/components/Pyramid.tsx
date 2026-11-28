"use client";

import type { Task } from "@/lib/types";

function Branch({ task, ids, currentId }: { task: Task; ids: string[]; currentId?: string }) {
  if (!ids.length) return null;
  return (
    <ul className="ml-3 border-l border-border pl-3">
      {ids.map((id) => {
        const n = task.nodes[id];
        const isCurrent = id === currentId;
        return (
          <li key={id} className="py-1">
            <span
              className={[
                "text-sm",
                n.done ? "text-muted line-through" : "",
                n.kind === "subgoal" ? "font-semibold" : "",
                isCurrent ? "rounded bg-accent/15 px-1 text-foreground" : "",
              ].join(" ")}
            >
              {n.done ? "✓ " : ""}
              {n.title}
              {n.kind === "subgoal" && n.children.length === 0 && !n.done ? (
                <span className="ml-1 font-normal text-muted">(not broken down yet)</span>
              ) : null}
            </span>
            <Branch task={task} ids={n.children} currentId={currentId} />
          </li>
        );
      })}
    </ul>
  );
}

export function Pyramid({ task, currentId }: { task: Task; currentId?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-sm font-semibold">{task.goal}</p>
      <Branch task={task} ids={task.rootChildren} currentId={currentId} />
    </div>
  );
}
