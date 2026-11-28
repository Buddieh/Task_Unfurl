# Task Unfurl

Type the task you're avoiding. Get one 2-minute next step. Tap **Done** for the next one, **Too big** to split it, **Not now** to park it.

Behind the card, the task is unfurled as a pyramid (Barbara Minto's Pyramid Principle): the goal as an outcome at the top, non-overlapping sub-goals under it, and concrete 2-minute actions at the leaves. Only the branch you're working on is broken down, one level at a time, so you never wait for (or pay for) a plan you won't use. The pyramid is hidden by default; tap **Show the pyramid** to see it, or **Why?** on a card to see what the step is for.

## Run locally

```bash
npm install
cp .env.example .env.local   # add your ANTHROPIC_API_KEY
npm run dev                  # http://localhost:3000
```

## Deploy (Vercel)

1. Import this repo in Vercel.
2. Set environment variables: `ANTHROPIC_API_KEY`, `APP_PASSCODE` (so strangers can't use your key), optionally `DAILY_LIMIT` and `CLAUDE_MODEL`.
3. In the Anthropic console, set a monthly spend limit. The in-app daily cap is best-effort on serverless.
4. On your phone, open the site and "Add to Home Screen".

## How it's built

- Next.js (App Router) + Tailwind, installable as a PWA (manifest).
- `src/app/api/breakdown/route.ts`: the only server code. Calls Claude with structured output (`start`, `expand`, `split` modes), checks the passcode and the daily cap. Stores nothing.
- `src/lib/prompt.ts`: the Pyramid / MECE prompt and the rules for what counts as a 2-minute action.
- `src/lib/tree.ts`: pure tree logic (next step, complete, split, skip).
- `src/lib/db.ts`: tasks live in IndexedDB on your device only.

Keyboard on PC: Enter = Done, B = Too big, N = Not now.
