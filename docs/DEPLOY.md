# Deploying the live link (Render, free, HTTPS)

The live link runs the **same Docker image** as `docker compose up`. HTTPS is required for the
microphone, and Render provides it automatically.

## Before you start

1. The repo must be **public** on GitHub, and the code you want live must be on the repo's
   **default branch** (`main`). Render deploys from that branch.
2. A free Render account: <https://render.com> → sign up with GitHub.

## Deploy (about 10 minutes, mostly build time)

1. In Render: **New → Blueprint** → pick this repository. Render reads `render.yaml`.
2. It asks for four secret values:
   - `GEMINI_API_KEY`: your key from Google AI Studio. Leave it empty if you want the live link
     to run the keyless demo (scripted Kiki with "try saying" hints).
   - `SARVAM_API_KEY`: Kiki's natural voice. Leave empty for the browser's voice. If the Sarvam
     credit runs out, each line falls back to the browser voice by itself.
   - `LLM_DAILY_LIMIT`: e.g. `200`. **Set this**: anyone with the link can use your quota, and
     when Kiki's count for the day reaches this number she switches to the demo script until
     the reset (midnight Pacific = 1:30 pm IST).
   - `ADMIN_PASSWORD`: protects `/admin` (usage, learners, conversations). **Set this** on a public link.
3. **Apply.** The first build takes about 5–8 minutes. When it's live you get a URL like
   `https://kiki-xxxx.onrender.com`.
4. Open it on your phone in **Chrome**, allow the microphone, and do a short call.

Every push to the default branch redeploys automatically, so **don't push unfinished work to
`main` while judges are testing**.

## Keep it awake until judging ends

Render's free plan sleeps after 15 minutes without visitors, and the next visit then takes about
a minute to load. A judge might think the link is broken. To keep it awake for free:

1. Sign up at <https://uptimerobot.com> (free).
2. **Add New Monitor** → type **HTTP(s)** → URL `https://<your-app>.onrender.com/api/status` →
   interval **5 minutes** → Create.

That also emails you if the site goes down. One always-on service fits inside Render's free
750 hours a month.

## Free-plan limits (and what to do about them)

| Limit | Effect | What to do |
| --- | --- | --- |
| Sleeps after 15 min without visitors | The first visit after that takes about a minute to load | During evaluation (until 2 Dec), keep it awake with a free uptime monitor (e.g. UptimeRobot) that opens `https://<your-app>.onrender.com/api/status` every 10 minutes. 750 free hours/month is enough to run one service all month. |
| No persistent disk | Chats, words and memories reset whenever the service restarts or redeploys | Fine for a demo. Reviewers each get their own fresh user anyway. |
| Shared CPU | Build is slow; replies are not affected much (the AI call dominates) | — |

## Check it works

- `https://<your-app>.onrender.com/api/status` shows `"db":"ok"` and `"llm":"gemini"` (or `"not_set"` for the keyless demo).
- The chat loads with no login, and the banner says which keys are not set.
- A call works by voice in Chrome on your phone.

## Other hosts

Any host that runs a Dockerfile with HTTPS works (Railway, Fly.io, Google Cloud Run…): build
the repo's `Dockerfile`, expose the port in the `PORT` environment variable (the app reads it),
set `DATA_DIR=/data`, and add the same env vars as above.
