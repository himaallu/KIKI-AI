# KIKI — speak a new language with a friend who never judges you

**Theme: Inclusive education**

Today, Indians try to learn a language by **tapping through apps and filling textbook exercises**, and still freeze when they have to speak. With KIKI the whole task — learning to speak — is **done by speaking**: Kiki is a voice-first AI friend who calls you, chats in a natural mix of your mother tongue and the language you're learning, and gently recasts your mistakes without ever saying "wrong".

The real product lives on WhatsApp. This prototype is a mobile web app styled like WhatsApp.

> 🚧 Work in progress. Phases 1–6 are done (skeleton; voice chat + onboarding; live call; real AI with Gemini/OpenAI/Claude + usage counter; words, recap and language dial; guardrails and failure handling). Sarvam voice is not built yet: see [`docs/IMPLEMENTATION_PLAN.md`](docs/IMPLEMENTATION_PLAN.md).

## How you talk to Kiki

There is no text box: **press and hold the mic button, speak, and let go** to send a voice note. Kiki answers with voice notes (tap ▶ to replay). Tell Kiki which language you want to speak and why, e.g. *"Mujhe English bolna seekhna hai, interview ke liye"*. The pill next to the mic (हिंदी / English / தமிழ் / ಕನ್ನಡ) sets which language the browser listens for. Quick-reply chips (Hindi → English, Tamil → Hindi, Hindi → Kannada, English → Hindi) are a backup. English speakers can just say *"I want to learn Hindi"*. You can answer *"Shall I call you now?"* by tapping Yes / Not now or by saying *"haan"* / *"abhi nahi"*.

### The call

Say yes to *"Shall I call you now?"* (or tap 📞 in the header once onboarded). Kiki speaks first, then the mic opens by itself: just talk, and when you pause for `SILENCE_END_MS` (1.5 s; longer if your sentence sounds unfinished, e.g. ends in *and*, *because*, *aur*) your turn ends and Kiki replies. You can also tap **Done talking**. The mic is never open while Kiki speaks. The screen shows the **language dial** (e.g. *20% English · 80% Hindi*), live captions with Kiki's gentle corrections underlined, mute, and end call. Without an LLM key, Kiki follows a scripted demo conversation for each language pair (she doesn't understand what you say; the screen shows a *try saying* hint for each turn) and ends the call after the closing line; calls also end automatically after `MAX_CALL_SECONDS`.

### After the call

- A **recap card** appears (and stays in the chat): *Today you said* (Kiki's natural versions of your sentences), words you can now say, new words, and the dial change, e.g. *Next call: 30% English ▲ from 20%*.
- **Language dial:** starts at 20%. After a call where you used 5 or more target-language words correctly, Kiki speaks 10% more of that language next time (up to 90%).
- **My words** (⋮ menu): *Understands* (words Kiki introduced) and *Can say* (words you've used correctly 3 times). During a call a toast shows *New word unlocked: office*.
- **Simulate next day (demo)** (⋮ menu): Kiki messages first, following up on something she remembers (*"So, interview kaisa gaya? Call karein?"*), with Yes / Not now. The next call opens with that memory.

### Safety and failure handling

- **Guardrails run before the AI**, on every call turn and voice note (`server/services/guardrails.js`, keywords in English, Hinglish, Hindi, Tamil and Kannada):
  - **Self-harm / crisis words** → Kiki says *"I'm really sorry you're feeling this way. Please call Tele-MANAS at 14416, it's free and open 24/7."*, a helpline screen shows **Tele-MANAS 14416 — free, 24/7** with a Call button, and the call is paused. The AI is never asked, and the topic isn't continued.
  - **Blocked topics** (politics, elections, party names, religion, war, violence, sex, caste, drugs, medical/legal/financial advice) → a soft redirect that acknowledges the topic, e.g. *"Achha, politics ki baat! Woh topic main skip karti hoon. Chalo, aur batao, aaj kya kiya?"* (in the learner's language mix). The 2nd time → *"Arre, phir se! Main sach mein ispe baat nahi karti…"*; the 3rd time in a call → *"Let's keep our calls about everyday stuff. Talk tomorrow!"* and the call ends. The AI's prompt also tells it to refuse anything the list misses, the same gentle way.
- **Noise / mishearing:** if Kiki hears sound but no words, very short text, or recognition confidence below `STT_MIN_CONFIDENCE` → *"Thoda shor hai, ek baar phir bolna?"*. Twice in a row → *"Lagta hai jagah noisy hai. Chalo, voice note bhej do, main sun lungi."*, the call ends, and you can send a voice note in the chat (with an AI key, Kiki answers voice notes).
- **Silence:** no sound for 6 s → *"Koi baat nahi, take your time."*; another 6 s → an easier yes/no question (*"Did you have chai today?"*).
- **Struggling:** when the AI notices you're stuck, Kiki uses 10% more of your mother tongue for the rest of that call (the saved dial doesn't change).
- **Slow AI:** if a reply takes more than 2.5 s, Kiki fills the gap with a short *"Achha…"*.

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
| `LLM_MODEL` | provider default (`gemini-3.5-flash-lite`, `gpt-4o-mini`, `claude-haiku-5-5`) | Any chat model from that provider; a model from another provider is ignored |
| `OPENAI_API_KEY` / `GEMINI_API_KEY` / `ANTHROPIC_API_KEY` | — | LLM key. Without one → scripted demo mode |
| `LLM_TEMPERATURE` | `0.4` | LLM sampling temperature |
| `LLM_DAILY_LIMIT` | — | Your plan's requests/day (for Gemini: AI Studio → Rate limits). Only used to show *requests left today* |
| `SARVAM_API_KEY` | — | Sarvam speech-to-text and text-to-speech. Without it → browser speech |
| `SARVAM_TTS_SPEAKER` | — | Sarvam voice name |
| `SILENCE_END_MS` | `1500` | Silence that ends your turn in a call (extended automatically for unfinished sentences) |
| `STT_MIN_CONFIDENCE` | `0.6` | Below this, Kiki asks you to repeat |
| `MAX_CALL_SECONDS` | `600` | Calls end automatically after this |

Placeholder values copied unchanged from `.env.example` (e.g. `your_openai_key_here`) are treated as not set.

## What works with and without keys

| Feature | No keys | With keys |
| --- | --- | --- |
| Kiki's replies | Scripted demo conversation (with *try saying* hints) | LLM (`LLM_PROVIDER`): replies to what you said, recasts mistakes, remembers facts across calls |
| Onboarding | Keyword detection | Keywords first; the LLM only when keywords can't tell |
| Speech-to-text | Browser Web Speech API (**Chrome only**) | Sarvam AI |
| Text-to-speech | Browser `speechSynthesis` | Sarvam AI |

`GET /api/status` reports which features are on, without ever exposing key values.

### Using Gemini (free tier)

1. Get a key in [Google AI Studio](https://aistudio.google.com/apikey).
2. `cp .env.example .env`, then set `LLM_PROVIDER=gemini`, leave `LLM_MODEL=` empty and paste the key after `GEMINI_API_KEY=` (no quotes).
3. Optional: set `LLM_DAILY_LIMIT` to your requests-per-day limit from AI Studio → Rate limits.
4. Restart: `docker compose up --force-recreate`.

**⋮ → Gemini usage** shows how many requests Kiki has sent today and in total, tokens, failures, and how many are left (based on `LLM_DAILY_LIMIT`; counts reset at midnight Pacific like Google's quotas). Google's API doesn't report remaining quota, and requests made with the same key outside this app aren't counted. The server logs every request: `[llm] gemini gemini-3.5-flash-lite · call reply · 886 ms · 769 in / 199 out · 2/500 requests today`. `GET /api/usage` returns the same numbers as JSON.

## Stack

Node.js 20 · Express · SQLite (`better-sqlite3`) · React + Vite + Tailwind CSS · one Docker Compose service.
