"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { db, saveTask } from "@/lib/db";
import { breakdown, BreakdownError, ERROR_TEXT, getPasscode, setPasscode } from "@/lib/api";
import {
  attachChildren,
  completeNode,
  depthOf,
  makeNodes,
  MAX_DEPTH,
  newId,
  nextStep,
  pathTo,
  removeNode,
  renameNode,
  siblingsOf,
} from "@/lib/tree";
import type { Task } from "@/lib/types";
import { Pyramid } from "./Pyramid";

const CRISIS_TEXT =
  "It sounds like you might be going through something heavy. You don't have to break this into steps. Please reach out to someone you trust, or a local crisis line (in Belgium: 1813 in Dutch, 0800 32 123 in French, or 112 in an emergency).";

function errorText(err: unknown): string {
  if (err instanceof BreakdownError) return ERROR_TEXT[err.code] ?? "Something went wrong. Try again.";
  return "Something went wrong. Try again.";
}

export default function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    const all = await db.tasks.orderBy("updatedAt").reverse().toArray();
    setTasks(all);
    setLoaded(true);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const update = useCallback(async (t: Task) => {
    await saveTask(t);
    setTasks((prev) => {
      const rest = prev.filter((p) => p.id !== t.id);
      return [t, ...rest];
    });
  }, []);

  const open = tasks.find((t) => t.id === openId) ?? null;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4 pb-10 pt-6">
      {open ? (
        <TaskView key={open.id} task={open} onChange={update} onBack={() => setOpenId(null)} />
      ) : (
        <Home
          tasks={tasks}
          loaded={loaded}
          onCreate={async (t) => {
            await update(t);
            setOpenId(t.id);
          }}
          onOpen={setOpenId}
          onDelete={async (id) => {
            await db.tasks.delete(id);
            refresh();
          }}
        />
      )}
    </main>
  );
}

function Home({
  tasks,
  loaded,
  onCreate,
  onOpen,
  onDelete,
}: {
  tasks: Task[];
  loaded: boolean;
  onCreate: (t: Task) => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [crisis, setCrisis] = useState(false);
  const [needPass, setNeedPass] = useState(false);
  const [pass, setPass] = useState("");

  useEffect(() => setPass(getPasscode()), []);

  async function submit() {
    const text = input.trim();
    if (!text || busy) return;
    setBusy(true);
    setError(null);
    setCrisis(false);
    try {
      const res = await breakdown({ mode: "start", task: text });
      if (res.crisis) {
        setCrisis(true);
        return;
      }
      const nodes = makeNodes(res.children, null);
      const now = Date.now();
      const task: Task = {
        id: newId(),
        input: text,
        goal: res.goal,
        nodes: Object.fromEntries(nodes.map((n) => [n.id, n])),
        rootChildren: nodes.map((n) => n.id),
        status: "active",
        stepsDone: 0,
        createdAt: now,
        updatedAt: now,
      };
      setInput("");
      onCreate(task);
    } catch (err) {
      if (err instanceof BreakdownError && err.code === "passcode") setNeedPass(true);
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const active = tasks.filter((t) => t.status !== "done");
  const done = tasks.filter((t) => t.status === "done");

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Task Unfurl</h1>
      <p className="mt-1 text-muted">One hard task in. One 2-minute step out.</p>

      <form
        className="mt-6"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label htmlFor="task" className="text-sm font-medium">
          What are you avoiding?
        </label>
        <textarea
          id="task"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          rows={3}
          maxLength={1000}
          placeholder="e.g. File my taxes"
          className="mt-2 w-full resize-none rounded-2xl border border-border bg-card p-4 text-lg outline-none focus:border-accent"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="mt-3 w-full rounded-2xl bg-accent py-4 text-lg font-semibold text-accent-ink disabled:opacity-50"
        >
          {busy ? "Unfurling…" : "Unfurl it"}
        </button>
        <p className="mt-2 text-xs text-muted">
          Your task text is sent to Anthropic&apos;s API to make the steps. Tasks are saved only on this device.
        </p>
      </form>

      {crisis ? <p className="mt-4 rounded-2xl border border-border bg-card p-4">{CRISIS_TEXT}</p> : null}
      {error ? <p className="mt-4 text-sm text-red-600 dark:text-red-400">{error}</p> : null}

      {needPass ? (
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setPasscode(pass);
            setNeedPass(false);
            setError(null);
          }}
        >
          <input
            type="password"
            value={pass}
            onChange={(e) => setPass(e.target.value)}
            placeholder="Passcode"
            className="flex-1 rounded-xl border border-border bg-card px-3 py-2"
          />
          <button className="rounded-xl border border-border px-4">Save</button>
        </form>
      ) : null}

      {loaded && active.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-sm font-semibold text-muted">In progress</h2>
          <ul className="mt-2 space-y-2">
            {active.map((t) => (
              <TaskRow key={t.id} task={t} onOpen={onOpen} onDelete={onDelete} />
            ))}
          </ul>
        </section>
      ) : null}

      {loaded && done.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-sm font-semibold text-muted">Done</h2>
          <ul className="mt-2 space-y-2">
            {done.slice(0, 10).map((t) => (
              <TaskRow key={t.id} task={t} onOpen={onOpen} onDelete={onDelete} />
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function TaskRow({ task, onOpen, onDelete }: { task: Task; onOpen: (id: string) => void; onDelete: (id: string) => void }) {
  return (
    <li className="flex items-center gap-2 rounded-2xl border border-border bg-card">
      <button className="flex-1 p-4 text-left" onClick={() => onOpen(task.id)}>
        <span className={task.status === "done" ? "text-muted line-through" : "font-medium"}>{task.goal}</span>
        <span className="mt-0.5 block text-xs text-muted">
          {task.stepsDone} step{task.stepsDone === 1 ? "" : "s"} done
          {task.status === "parked" ? " · parked" : ""}
        </span>
      </button>
      <button
        aria-label="Delete task"
        className="px-4 py-4 text-muted hover:text-foreground"
        onClick={() => onDelete(task.id)}
      >
        ×
      </button>
    </li>
  );
}

function TaskView({ task, onChange, onBack }: { task: Task; onChange: (t: Task) => Promise<void>; onBack: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [crisis, setCrisis] = useState(false);
  const [showPyramid, setShowPyramid] = useState(false);
  const [showWhy, setShowWhy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [timerEnd, setTimerEnd] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const expanding = useRef<string | null>(null);

  const step = nextStep(task);

  // Lazily break down the sub-goal in the way, one level at a time.
  useEffect(() => {
    if (!step?.needsExpand || busy || error) return;
    const node = step.node;
    if (expanding.current === node.id) return;
    expanding.current = node.id;
    setBusy(true);
    breakdown({
      mode: "expand",
      task: task.input,
      goal: task.goal,
      path: pathTo(task, node.id),
      siblings: siblingsOf(task, node.id),
      actionsOnly: depthOf(task, node.id) >= MAX_DEPTH - 1,
    })
      .then(async (res) => {
        if (res.crisis) setCrisis(true);
        // Wait for the save so the effect doesn't re-run on the stale task and expand twice.
        else await onChange(attachChildren(task, node.id, res.children));
      })
      .catch((err) => setError(errorText(err)))
      .finally(() => {
        expanding.current = null;
        setBusy(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the node id on purpose
  }, [step?.node.id, step?.needsExpand, busy, error, task, onChange]);

  useEffect(() => {
    if (!timerEnd) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [timerEnd]);

  const current = step && !step.needsExpand ? step.node : null;

  const done = useCallback(() => {
    if (!current || busy) return;
    setTimerEnd(null);
    setShowWhy(false);
    onChange(completeNode(task, current.id));
  }, [current, busy, task, onChange]);

  const tooBig = useCallback(async () => {
    if (!current || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await breakdown({
        mode: "split",
        task: task.input,
        goal: task.goal,
        path: pathTo(task, current.id),
        siblings: siblingsOf(task, current.id),
      });
      if (res.crisis) setCrisis(true);
      else await onChange(attachChildren(task, current.id, res.children));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }, [current, busy, task, onChange]);

  const notNow = useCallback(() => {
    onChange({ ...task, status: "parked", updatedAt: Date.now() });
    onBack();
  }, [task, onChange, onBack]);

  // Keyboard shortcuts on PC: Enter = Done, B = Too big, N = Not now.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (editing || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "Enter") {
        e.preventDefault();
        done();
      } else if (e.key.toLowerCase() === "b") tooBig();
      else if (e.key.toLowerCase() === "n") notNow();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editing, done, tooBig, notNow]);

  // Re-opening a parked task makes it active again.
  useEffect(() => {
    if (task.status === "parked") onChange({ ...task, status: "active", updatedAt: Date.now() });
  }, [task, onChange]);

  const remaining = timerEnd ? Math.max(0, Math.ceil((timerEnd - now) / 1000)) : 0;
  const why = current ? [...pathTo(task, current.id).slice(0, -1)].reverse() : [];

  return (
    <>
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="py-2 pr-4 text-muted hover:text-foreground">
          ← Tasks
        </button>
        <span className="text-sm text-muted">{task.stepsDone} done</span>
      </div>

      <p className="mt-2 text-sm text-muted">Goal</p>
      <h1 className="text-xl font-semibold leading-snug">{task.goal}</h1>

      <div className="mt-6 flex-1">
        {crisis ? (
          <p className="rounded-2xl border border-border bg-card p-4">{CRISIS_TEXT}</p>
        ) : task.status === "done" ? (
          <div className="rounded-3xl border border-border bg-card p-6 text-center">
            <p className="text-3xl">✓</p>
            <p className="mt-2 text-lg font-semibold">Done. That was the whole thing.</p>
            <p className="mt-1 text-muted">{task.stepsDone} small steps.</p>
          </div>
        ) : current ? (
          <div className="rounded-3xl border border-border bg-card p-6 shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">Next · about {current.minutes} min</p>
            {editing ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const t = draft.trim();
                  if (t) onChange(renameNode(task, current.id, t));
                  setEditing(false);
                }}
              >
                <input
                  autoFocus
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={() => setEditing(false)}
                  className="mt-2 w-full rounded-xl border border-border bg-background p-2 text-2xl font-semibold"
                />
              </form>
            ) : (
              <button
                className="mt-2 block text-left text-2xl font-semibold leading-snug"
                onClick={() => {
                  setDraft(current.title);
                  setEditing(true);
                }}
                title="Tap to edit"
              >
                {current.title}
              </button>
            )}
            {current.doneWhen ? <p className="mt-2 text-muted">Done when: {current.doneWhen}</p> : null}

            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <button
                className="text-accent underline-offset-2 hover:underline"
                onClick={() => setTimerEnd(timerEnd ? null : Date.now() + 120_000)}
              >
                {timerEnd ? (remaining > 0 ? `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")} · stop` : "Time's up. Keep going?") : "Start 2-min timer"}
              </button>
              {why.length > 0 ? (
                <button className="text-muted hover:text-foreground" onClick={() => setShowWhy(!showWhy)}>
                  Why?
                </button>
              ) : null}
              <button className="text-muted hover:text-foreground" onClick={() => onChange(removeNode(task, current.id))}>
                Skip
              </button>
            </div>
            {showWhy ? (
              <ol className="mt-3 space-y-1 border-l border-border pl-3 text-sm text-muted">
                {why.map((w, i) => (
                  <li key={i}>so that: {w}</li>
                ))}
                <li>so that: {task.goal}</li>
              </ol>
            ) : null}
          </div>
        ) : (
          <div className="rounded-3xl border border-dashed border-border p-6 text-center text-muted">
            {busy ? "Finding your next small step…" : error ? "Couldn't get the next step." : "…"}
          </div>
        )}

        {error ? (
          <div className="mt-3 flex items-center justify-between gap-3 text-sm">
            <span className="text-red-600 dark:text-red-400">{error}</span>
            <button className="rounded-lg border border-border px-3 py-1" onClick={() => setError(null)}>
              Retry
            </button>
          </div>
        ) : null}
      </div>

      {current && task.status !== "done" && !crisis ? (
        <div className="sticky bottom-4 mt-6 grid grid-cols-4 gap-2">
          <button
            onClick={done}
            disabled={busy}
            className="col-span-4 rounded-2xl bg-accent py-5 text-xl font-semibold text-accent-ink disabled:opacity-50"
          >
            Done
          </button>
          <button
            onClick={tooBig}
            disabled={busy}
            className="col-span-2 rounded-2xl border border-border bg-card py-3 font-medium disabled:opacity-50"
          >
            {busy ? "Splitting…" : "Too big"}
          </button>
          <button onClick={notNow} className="col-span-2 rounded-2xl border border-border bg-card py-3 font-medium">
            Not now
          </button>
        </div>
      ) : null}

      <div className="mt-6">
        <button className="text-sm text-muted hover:text-foreground" onClick={() => setShowPyramid(!showPyramid)}>
          {showPyramid ? "Hide the pyramid" : "Show the pyramid"}
        </button>
        {showPyramid ? (
          <div className="mt-2">
            <Pyramid task={task} currentId={current?.id} />
          </div>
        ) : null}
        <p className="mt-4 hidden text-xs text-muted sm:block">Keys: Enter = Done · B = Too big · N = Not now</p>
      </div>
    </>
  );
}
