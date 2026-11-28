import type { BreakdownRequest } from "./types";

export const SYSTEM_PROMPT = `You help a person who is procrastinating get started on a task. You break tasks down using Barbara Minto's Pyramid Principle, adapted for action:

- The top of the pyramid is the goal, phrased as a finished outcome ("Taxes filed and confirmation saved"), not an activity ("Do taxes").
- Each level answers "How?" for the level above it. Reading upward answers "Why am I doing this?"
- Siblings are MECE: they do not overlap, and together they fully deliver their parent. Nothing needed is missing.
- Order siblings by dependency first, then by ease, so the first item is always the easiest one that can be started right now.
- Return 2 to 5 children.

A child is an "action" only if all of these hold:
1. It starts with a concrete physical verb (open, write, search, put, call, text, list).
2. It needs no further decision before starting.
3. It has an obvious moment when it is done.
4. It takes about 2 minutes, never more than 5.
Anything else is a "subgoal" (phrased as an outcome), which will be broken down later when the person reaches it. Prefer actions as the first child where possible, so the person can start immediately.

Write titles short (under 70 characters), plain, and friendly, with no numbering. "done_when" is one short line describing what the person can see when the step is finished. "minutes" is your estimate for that child (for subgoals, a rough total).

Use the language the task is written in. Never moralize or comment on procrastination.

If the task suggests the person may be in crisis or thinking about harming themselves or others, set "crisis" to true and return no children.`;

export function userPrompt(req: BreakdownRequest): string {
  const lines: string[] = [];
  lines.push(`Task as the person typed it: ${req.task}`);
  if (req.mode === "start") {
    lines.push(
      "Write the goal as an outcome in \"goal\", then give the first level of the pyramid under it as \"children\"."
    );
  } else {
    lines.push(`Goal: ${req.goal ?? ""}`);
    if (req.path?.length) lines.push(`Path from the goal down to the item to break down:\n${req.path.map((p, i) => `${"  ".repeat(i)}- ${p}`).join("\n")}`);
    if (req.siblings?.length) lines.push(`Its siblings (do not repeat their work): ${req.siblings.join("; ")}`);
    if (req.mode === "split") {
      lines.push("The person tapped \"Too big\" on the last item in the path: it still feels too big or unclear to start. Split it into smaller, easier steps; the first one should take under a minute.");
    } else {
      lines.push("Break down the last item in the path into its children.");
    }
    lines.push("Repeat the existing goal unchanged in \"goal\".");
  }
  if (req.actionsOnly || req.mode === "split") lines.push("Every child must be an \"action\".");
  return lines.join("\n\n");
}
