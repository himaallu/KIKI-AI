# KIKI — a friend who calls you to practise a new language, without judging you

**Hackathon theme: Inclusive education**

Today, Indians try to learn a new language by **tapping through apps and filling textbook exercises**, and still freeze when they have to speak. With KIKI, the whole task, learning to speak, is **done by speaking**. Kiki is a voice-first AI friend who calls you, talks in a natural mix of your mother tongue and the language you're learning, and quietly repeats your sentences the right way instead of ever saying "wrong".

The real product lives on WhatsApp. This prototype is a mobile web app styled like WhatsApp, so it runs anywhere with no approval process.

| | |
| --- | --- |
| 🎬 Demo video | _add the YouTube link here_ |
| 🌐 Live link | _add the Render link here_ (see [docs/DEPLOY.md](docs/DEPLOY.md)) |
| 🗂️ Plan | [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) |

| Onboarding by voice | Live call with gentle corrections | Recap after the call |
| --- | --- | --- |
| ![Chat: Kiki's voice-note greeting, the user's voice note "Mujhe English bolna seekhna hai, interview ke liye", Kiki's reply and the "Shall I call you now?" offer with Yes / Not now](docs/screenshots/1-chat-onboarding.png) | ![Call screen: timer, language dial "20% English · 80% Hindi", captions where Kiki's natural version "you went to the office and your boss was angry" is underlined](docs/screenshots/2-call-recast.png) | ![Recap card: "Today you said: I went to the office and my boss was angry", new words, and "Next call: 30% English, up from 20%"](docs/screenshots/3-recap.png) |
| **My words** | **Next day: Kiki remembers** | **Safety: helpline** |
| ![My words: two columns, Understands (13) and Can say, with progress dots](docs/screenshots/4-my-words.png) | ![After a "Next day" divider, Kiki's voice note "So, interview kaisa gaya? Call karein?" with Yes / Not now](docs/screenshots/5-next-day.png) | ![Helpline screen: "You don't have to go through this alone", Tele-MANAS 14416, free 24/7, Call button; Kiki has paused the call](docs/screenshots/6-helpline.png) |

## The core flow

1. Choose the language pair in chat. Hold the microphone to send a voice note, type a reply, or use a suggested answer.
2. Kiki asks about your work or studies, learning goal, speaking level and daily practice time. You can skip the work question. Your answers carry over to future visits.
3. Start with a short exercise in chat. Tap the phone when you want a call. On your next visit on a new day, Kiki can suggest practice for your chosen time budget.
4. **Live voice call.** Kiki speaks first, then just talk; when you pause, she replies. She mixes your mother tongue with the new language and recasts mistakes: *"Today I go to office and boss was angry"* → *"Oh no, **you went to the office and your boss was angry**? Kyun, kya hua?"*
5. **After the call:** a recap card (what you said, new words), your **My words** list, and the **language dial** moving up (20% → 30% English) when you used enough words.
6. **Guardrails:** blocked topics are redirected, and any mention of self-harm shows the **Tele-MANAS 14416** helpline.

Language pairs: **Hindi → English** (main demo), **Tamil → Hindi**, **Hindi → Kannada**, **English → Hindi**.

## Run it (no keys needed)

Requirements: Docker with Docker Compose. Then:

```bash
git clone https://github.com/himaallu/KIKI-AI.git
cd KIKI-AI
docker compose up --build
```

Open **<http://localhost:3000> in Google Chrome** and allow the microphone. No `.env` file is needed: the app starts in **demo mode** with the browser's built-in speech, and banners say which keys are *not set*. The demo call follows a script for each language pair and shows a *"try saying…"* hint for each turn.

> **Use Google Chrome** (desktop or Android) for voice. Browser speech recognition is Chrome-only (recent Safari mostly works) and needs an internet connection. The microphone needs `localhost` or HTTPS.

### Run without Docker (development)

```bash
cd server && npm install && npm run dev      # API on http://localhost:3000
```

```bash
cd web && npm install && npm run dev         # UI on http://localhost:5173 (proxies /api)
```

## Use the real AI (Gemini free tier, or OpenAI / Claude)

1. Get a key in [Google AI Studio](https://aistudio.google.com/apikey).
2. Create your `.env` from the template: `cp .env.example .env`.
3. In `.env` set `LLM_PROVIDER=gemini`, leave `LLM_MODEL=` empty, and paste the key after `GEMINI_API_KEY=` (no quotes).
4. Optional but recommended: set `LLM_DAILY_LIMIT` to your requests-per-day limit from AI Studio → Rate limits.
5. Restart: `docker compose up --build`.

With a key, Kiki replies to what you actually said, recasts your mistakes, remembers facts across calls ("So, did your boss calm down?"), answers voice notes in the chat, and lowers the dial for the rest of a call if you're struggling. `.env` is in `.gitignore`: **never commit real keys**.

**⋮ → Gemini usage** shows how many AI requests Kiki has sent today and in total, tokens, failures, and how many are left. Google's API doesn't report remaining quota, so *left* = `LLM_DAILY_LIMIT` − Kiki's own count (requests made with the same key elsewhere aren't included), and the count resets at midnight Pacific like Google's quotas. When the count reaches `LLM_DAILY_LIMIT`, Kiki switches to the demo script until the reset, which protects your key on a public live link. The server logs every request:
`[llm] gemini gemini-3.5-flash-lite · call reply · 886 ms · 769 in / 199 out · 2/500 requests today`

## Environment variables

Every variable is optional. Placeholder values copied unchanged from `.env.example` (e.g. `your_gemini_key_here`) count as *not set*.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Port on your computer (the container always listens on 3000; hosts like Render set it) |
| `DATA_DIR` | `/data` in Docker, `./data` locally | Where the SQLite database lives |
| `LLM_PROVIDER` | the provider that has a key | `gemini`, `openai` or `anthropic` |
| `LLM_MODEL` | `gemini-3.5-flash-lite` / `gpt-4o-mini` / `claude-haiku-5-5` | Any chat model from that provider (a model from another provider is ignored) |
| `GEMINI_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | — | LLM key. Without one: scripted demo mode |
| `LLM_TEMPERATURE` | `0.4` | LLM sampling temperature |
| `LLM_DAILY_LIMIT` | — | Your plan's requests/day. Shows *left today*; at the limit Kiki uses the demo script until the reset |
| `ELEVENLABS_API_KEY` | — | Enables ElevenLabs playback. Takes precedence over Sarvam when both keys are set. |
| `ELEVENLABS_VOICE_ID` | `JBFqnCBsd6RMkjVDRZzb` | Voice ID from ElevenLabs |
| `ELEVENLABS_MODEL` | Automatic | Defaults to v4 for Hindi-script Hindi/English replies and v3 otherwise. Set an explicit model to override. |
| `SARVAM_API_KEY` | — | Enables Sarvam audio for Kiki’s chat notes and calls, including in demo mode |
| `SARVAM_TTS_SPEAKER` | — | Bulbul v3 speaker ID (default `priya`) |
| `SILENCE_END_MS` | `1500` | Silence that ends your turn on a call (longer automatically for unfinished sentences) |
| `STT_MIN_CONFIDENCE` | `0.6` | Below this recognition confidence Kiki asks you to repeat ("Thoda shor hai…") |
| `MAX_CALL_SECONDS` | `600` | Calls end automatically after this |

## What works with and without keys

| Feature | No keys | With an LLM key |
| --- | --- | --- |
| Kiki's replies on a call | Scripted conversation per language pair, with *try saying* hints | LLM: replies to what you said, recasts mistakes, remembers facts |
| Onboarding | Keyword detection (romanised, Devanagari, Tamil, Kannada) | The LLM reads the answer, keywords fill gaps |
| Voice notes after onboarding | Guided practice prompts | Kiki answers them |
| Words, recap, language dial | ✅ (seeded by the script) | ✅ (from the LLM's word lists) |
| Guardrails, helpline, noise and silence handling | ✅ | ✅, plus the LLM flags self-harm risk the keywords miss |
| Speech-to-text / text-to-speech | Browser (Chrome) | Browser recognition; ElevenLabs or Sarvam playback when configured |

`GET /api/status` reports which features are on, without ever exposing key values.

## Safety and failure handling

- **Guardrails run before the AI**, on every call turn and voice note (`server/services/guardrails.js`; English, Hinglish, Hindi, Tamil, Kannada, plus common speech-recognition mishearings):
  - **Self-harm / crisis** → *"I'm really sorry you're feeling this way. Please call Tele-MANAS at 14416, it's free and open 24/7."*, a helpline screen (**Tele-MANAS 14416 — free, 24/7**, with a Call button), and the call is paused. The AI is never asked and the topic isn't continued. With a key, the AI also returns a `self_harm_risk` flag that triggers the same flow for indirect or garbled mentions. No recap card is shown after such a call.
  - **Blocked topics** (politics, religion, war, violence, sex, caste, drugs, medical/legal/financial advice) → a soft redirect that acknowledges the topic, e.g. *"Achha, politics ki baat! Woh topic main skip karti hoon. Chalo, aur batao, aaj kya kiya?"*. The 2nd time → *"Arre, phir se!…"*; the 3rd time in a call → *"Let's keep our calls about everyday stuff. Talk tomorrow!"* and the call ends.
- **Noise / mishearing:** sound but no words, very short text, or low confidence → *"Thoda shor hai, ek baar phir bolna?"*. Twice in a row → *"Lagta hai jagah noisy hai. Chalo, voice note bhej do, main sun lungi."* and the call ends so you can send a voice note.
- **Silence:** no sound for 6 s → *"Koi baat nahi, take your time."*; another 6 s → an easier yes/no question (*"Did you have chai today?"*).
- **Struggling:** Kiki uses 10% more of your mother tongue for the rest of the call.
- **Slow AI:** after 2.5 s Kiki fills the gap with a short *"Achha…"*. If the AI fails she asks you to repeat; if the quota runs out she says goodbye warmly.

## How it works

```
 Chrome                                   Express server (Node 20)                    LLM (optional)
 ──────                                   ────────────────────────                    ──────────────
 hold-to-talk / call mic
   └─ Web Speech API → text ──POST /api/turn──▶ 1. noise check
                                               2. guardrails (keywords)  ──crisis──▶ helpline
                                               3. LLM reply (JSON) ─────────────────▶ Gemini / OpenAI / Claude
                                                  or demo script                      (prompt: server/prompts/kiki.js)
                                               4. save messages, words, memory facts (SQLite)
 speechSynthesis ◀── reply + recasts + action ─┘
 (Kiki's voice; mic stays closed while she talks)
```

- **Frontend:** React + Vite + Tailwind (`web/`). Screens: chat, call, recap, my words, settings.
- **Backend:** Express (`server/`), SQLite via `better-sqlite3` in `DATA_DIR`.
- **One Docker image:** a multi-stage `Dockerfile` builds the frontend and serves it from Express. `docker-compose.yml` runs a single `app` service with a `kiki-data` volume.

### API

| Endpoint | What it does |
| --- | --- |
| `GET /api/status` | Which features are on (`llm`, `stt`, `tts`, `demoMode`…) |
| `POST /api/user` · `GET /api/user/:id` | Get or create the local user (id kept in `localStorage`) with the chat history |
| `POST /api/user/reset` · `/settings` · `/next-day` | Reset demo · change language pair / call time · "Simulate next day" |
| `POST /api/turn` | One turn: `mode: "chat"` (onboarding, voice notes, call offer) or `mode: "call"` |
| `POST /api/call/start` · `/end` | Start a call (Kiki's first line) · end it (recap, dial) |
| `GET /api/words?userId=` | My words: *understands* and *can say* lists |
| `GET /api/usage` | AI requests today / total, tokens, left today |

### Project layout

```
docker-compose.yml  Dockerfile  .env.example  render.yaml
server/  index.js  config.js  db.js
         routes/    status, user, turn, call, words, usage
         services/  llm, brain, demoScript, guardrails, onboarding, words, dial, recap, usage, languages
         prompts/   kiki.js (system prompt + JSON schema)
web/src/ App.jsx  api.js
         screens/   ChatScreen, CallScreen, RecapCard, WordsScreen, SettingsScreen
         voice/     browserStt (hold-to-talk), turn + recorder (call turn-taking, silence detection), player (browser TTS)
         components/  bubbles, dial bar, banners, voice picker, usage sheet, helpline
docs/    IMPLEMENTATION_PLAN.md  DEPLOY.md  screenshots/
```

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Mic doesn't work | Use Chrome, allow the microphone (icon left of the address bar), and use `localhost` or HTTPS. |
| Kiki's voice is silent (Chrome on macOS) | Chrome's speech engine can get stuck. Kiki retries with other voices and tells you if it's stuck; quitting Chrome fully (Cmd+Q) fixes it. To test without quitting: `open -na "Google Chrome" --args --user-data-dir="$HOME/kiki-chrome" http://localhost:3000` |
| Kiki's voice sounds bad | ⋮ → **Kiki's voice** lets you preview available voices. Enable the two local Hindi voice settings in .env.example and run `docker compose up -d --build` to offer Asha, Meera and Kabir. |
| Your English voice notes appear in Hindi script | Tap the language pill next to the mic until it says **English**. |
| Kiki cuts you off / waits too long | Pause slightly longer, or tap **Done talking**. Tune `SILENCE_END_MS`. |
| "Thoda shor hai" when you spoke clearly | Chrome gave low confidence: lower `STT_MIN_CONFIDENCE` (e.g. `0.4`). |
| Banner says the daily limit or quota is used up | Wait for the reset (1:30 pm IST) or raise `LLM_DAILY_LIMIT`. |

## Privacy

Everything is stored in your own SQLite database (`DATA_DIR`). Chrome's speech recognition sends your audio to Google to transcribe it. With an LLM key, the text of the conversation is sent to that provider. No accounts, no tracking, no keys in the repo.

## Limitations and next steps

- Voice input defaults to browser recognition. Choose ElevenLabs transcription in chat to transcribe while speaking. If the live connection fails, Kiki submits the recorded clip on release. With an ElevenLabs or Sarvam key, Kiki streams synthesized MP3 audio and uses the selected browser voice as a backup. Run `docker compose exec app npm run voice:prepare` to synthesize the fixed greeting, language-goal questions and call prompts in advance. This uses provider quota and saves the recordings under `DATA_DIR/fixed-speech`. Without preparation, they are generated on first playback.
- Real WhatsApp calling, scheduled daily calls and reminders, multi-user accounts and payments are out of scope for this prototype.
- More language pairs, and open-source speech models to bring the cost per minute down.

### Conversation settings and timing

In Settings, **Explain things in** sets the coaching language independently of the language pair. Learners can also say “explain in Hindi” or “हिंदी में समझाओ”. Practice invitations remember the phrase until the learner accepts or postpones it.

For voice turns, the browser records a Performance entry named `kiki-turn-to-playback` when playback starts. In DevTools, run `performance.getEntriesByName('kiki-turn-to-playback')` to see the total and the end detection, transcription, reply and audio startup durations in milliseconds. On calls the starting point is the last detected speech. For held voice notes it is microphone release. The speech response includes a `Server-Timing` synthesis metric; local voices may already be generating while Claude finishes the turn.
