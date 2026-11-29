# KIKI — speak a new language with a friend who never judges you

**Theme: Inclusive education**

Today, Indians try to learn a language by **tapping through apps and filling textbook exercises**, and still freeze when they have to speak. With KIKI the whole task — learning to speak — is **done by speaking**: Kiki is a voice-first AI friend who calls you, chats in a natural mix of your mother tongue and the language you're learning, and gently recasts your mistakes without ever saying "wrong".

The real product lives on WhatsApp. This prototype is a mobile web app styled like WhatsApp.

> 🚧 Work in progress. Phases 1–2 are done (skeleton; voice chat + onboarding): see [`docs/IMPLEMENTATION_PLAN.md`](docs/IMPLEMENTATION_PLAN.md).

## How you talk to Kiki

There is no text box: **press and hold the mic button, speak, and let go** to send a voice note. Kiki answers with voice notes (tap ▶ to replay). Tell Kiki which language you want to speak and why, e.g. *"Mujhe English bolna seekhna hai, interview ke liye"*. The pill next to the mic (हिंदी / English / தமிழ் / ಕನ್ನಡ) sets which language the browser listens for. Quick-reply chips (Hindi → English, Tamil → Hindi, Hindi → Kannada, English → Hindi) are a backup. English speakers can just say *"I want to learn Hindi"*. You can answer *"Shall I call you now?"* by tapping Yes / Not now or by saying *"haan"* / *"abhi nahi"*.

**Use Google Chrome** for voice input when no Sarvam key is set: browser speech recognition is Chrome-only (recent Safari also works) and needs an internet connection. The ⋮ menu has **Reset demo**.

## Run it (no keys needed)

```bash
docker compose up --build
```

Open <http://localhost:3000>. No `.env` file is needed: the app starts in **demo mode** with the browser's built-in speech, and shows banners saying which keys are not set.

> Needs Docker Compose v2.24+ (for the optional `.env` file).

### Run without Docker (for development)

```bash
cd server && npm install && npm run dev      # API on http://localhost:3000
```

```bash
cd web && npm install && npm run dev         # UI on http://localhost:5173 (proxies /api)
```

## Environment variables

Copy `.env.example` to `.env` and fill in only what you have. Every variable is optional.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `DATA_DIR` | `/data` (Docker), `./data` (local) | Where the SQLite file lives |
| `LLM_PROVIDER` | auto-detect from keys | `openai`, `gemini` or `anthropic` |
| `LLM_MODEL` | provider default | Any chat model from that provider |
| `OPENAI_API_KEY` / `GEMINI_API_KEY` / `ANTHROPIC_API_KEY` | — | LLM key. Without one → scripted demo mode |
| `LLM_TEMPERATURE` | `0.4` | LLM sampling temperature |
| `SARVAM_API_KEY` | — | Sarvam speech-to-text and text-to-speech. Without it → browser speech |
| `SARVAM_TTS_SPEAKER` | — | Sarvam voice name |
| `SILENCE_END_MS` | `1200` | Silence that ends your turn in a call |
| `STT_MIN_CONFIDENCE` | `0.6` | Below this, Kiki asks you to repeat |
| `MAX_CALL_SECONDS` | `600` | Calls end automatically after this |

Placeholder values copied unchanged from `.env.example` (e.g. `your_openai_key_here`) are treated as not set.

## What works with and without keys

| Feature | No keys | With keys |
| --- | --- | --- |
| Kiki's replies | Scripted demo conversation | LLM (`LLM_PROVIDER`) |
| Speech-to-text | Browser Web Speech API (**Chrome only**) | Sarvam AI |
| Text-to-speech | Browser `speechSynthesis` | Sarvam AI |

`GET /api/status` reports which features are on, without ever exposing key values.

## Stack

Node.js 20 · Express · SQLite (`better-sqlite3`) · React + Vite + Tailwind CSS · one Docker Compose service.
