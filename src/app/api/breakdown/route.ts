import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import * as z from "zod/v4";
import { timingSafeEqual } from "node:crypto";
import { SYSTEM_PROMPT, userPrompt } from "@/lib/prompt";
import type { BreakdownRequest, BreakdownResponse } from "@/lib/types";

export const runtime = "nodejs";

const MODEL = process.env.CLAUDE_MODEL || "claude-haiku-5-5";
const DAILY_LIMIT = Number(process.env.DAILY_LIMIT || 60);

const OutputSchema = z.object({
  goal: z.string(),
  crisis: z.boolean(),
  children: z.array(
    z.object({
      title: z.string(),
      kind: z.enum(["action", "subgoal"]),
      minutes: z.number(),
      done_when: z.string(),
    })
  ),
});

const RequestSchema = z.object({
  mode: z.enum(["start", "expand", "split"]),
  task: z.string().trim().min(1).max(1000),
  goal: z.string().max(500).optional(),
  path: z.array(z.string().max(300)).max(10).optional(),
  siblings: z.array(z.string().max(300)).max(10).optional(),
  actionsOnly: z.boolean().optional(),
});

// Best-effort daily cap. On serverless hosting this counter resets when an instance
// restarts, so also set a monthly spend limit in the Anthropic console.
const usage = { day: "", count: 0 };
function underDailyCap(): boolean {
  const today = new Date().toISOString().slice(0, 10);
  if (usage.day !== today) {
    usage.day = today;
    usage.count = 0;
  }
  if (usage.count >= DAILY_LIMIT) return false;
  usage.count += 1;
  return true;
}

function passcodeOk(req: Request): boolean {
  const expected = process.env.APP_PASSCODE;
  if (!expected) return true; // no passcode configured (local development)
  const given = req.headers.get("x-passcode") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  client ??= new Anthropic(); // reads ANTHROPIC_API_KEY
  return client;
}

export async function POST(req: Request) {
  if (!passcodeOk(req)) return Response.json({ error: "passcode" }, { status: 401 });

  const parsed = RequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad_request" }, { status: 400 });
  const body: BreakdownRequest = parsed.data;

  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ error: "server_key" }, { status: 500 });
  if (!underDailyCap()) return Response.json({ error: "daily_limit" }, { status: 429 });

  try {
    const message = await getClient().messages.parse({
      model: MODEL,
      max_tokens: 4000,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userPrompt(body) }],
      output_config: { effort: "low", format: zodOutputFormat(OutputSchema) },
    });

    if (message.stop_reason === "refusal") {
      return Response.json({ error: "refused" }, { status: 422 });
    }
    const out = message.parsed_output;
    if (!out) return Response.json({ error: "bad_output" }, { status: 502 });

    const result: BreakdownResponse = {
      goal: out.goal.trim() || body.goal || body.task,
      crisis: out.crisis,
      children: out.children.slice(0, 5).map((c) => ({
        ...c,
        kind: body.actionsOnly || body.mode === "split" ? "action" : c.kind,
        minutes: Math.max(1, Math.round(c.minutes)),
      })),
    };
    if (!result.crisis && result.children.length === 0) {
      return Response.json({ error: "bad_output" }, { status: 502 });
    }
    return Response.json(result);
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return Response.json({ error: "busy" }, { status: 503 });
    if (err instanceof Anthropic.AuthenticationError) return Response.json({ error: "server_key" }, { status: 500 });
    if (err instanceof Anthropic.APIError) return Response.json({ error: "upstream" }, { status: 502 });
    throw err;
  }
}
