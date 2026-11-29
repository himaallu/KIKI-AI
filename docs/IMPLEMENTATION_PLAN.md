# KIKI — Implementation Plan (Round 2 prototype)

> Put this file at `docs/IMPLEMENTATION_PLAN.md` in the repo. When you start Claude Code, say:
> "Read docs/IMPLEMENTATION_PLAN.md and build Phase 1. Stop at the end of the phase so I can test."
> Then do the same for each phase.

**Deadline:** Submit by 30 Nov, 11:59 pm (IST). Aim to finish code by 30 Nov, 2 pm, so the demo, deck and submission checks have buffer.

---

## 0. Hackathon requirements checklist (from the Round 2 page — every item must be ✅ before submitting)

| # | Requirement (from the hackathon page) | How this plan covers it | Section |
| --- | --- | --- | --- |
| 1 | **Pick one theme** from: Public infrastructure, Healthcare access, Inclusive education, Livelihoods, Everyday access | **Inclusive education** — state it in the README title area, the deck (slide 1) and the video intro | §1, §15, §16 |
| 2 | **The main task is done by speaking**: take something Indians do today by typing, tapping or filling forms, and make it work by voice | Today people learn languages by **tapping through apps (Duolingo) and filling textbook exercises**; with KIKI the whole task is done by talking. Say this exact framing in README, deck and video | §1, §15, §16 |
| 3 | **Voice-first: end users give input by voice** | Every step (onboarding, chat, call) is done by voice. Buttons only for Yes/Not now and settings. No required typing anywhere | §10, §11 |
| 4 | **One core flow that works end to end, not a full product** | Chat → onboarding by voice → permission → live call with recasts → recap/words/dial | §1 |
| 5 | **Code on GitHub, public** | Public repo; keep it public **until Round 3 ends** if shortlisted, otherwise at least until Round 2 results (2 Dec) | §17 |
| 6 | **Starts without any secret keys** | Demo mode + browser speech; app shows its main screen with no `.env` | §5, §9, §12 |
| 7 | **Runs with Docker Compose** (any stack allowed) | `docker compose up` single `app` service | §12 |
| 8 | **`.env.example` listing every environment variable with placeholder values; never commit real keys** | Full list in §5; `.env` in `.gitignore`; key scan in §14 | §5, §14 |
| 9 | **A feature that needs a key shows "key not set"** | `/api/status` + banners that literally say "… key not set" | §5 |
| 10 | **YouTube demo, public or unlisted, max 3 minutes, showing the product working** (Vimeo / Google Drive rejected) | Script in §15; show a **live voice interaction**; upload to YouTube as Unlisted; check length ≤ 3:00 | §15, §17 |
| 11 | **Pitch deck PDF** covering problem & solution, your users, **addressable market**, **third-party dependencies (voice providers, models, APIs) with their cost or availability risks**, and the **go-to-market / launch plan** | Deck outline in §16 covers every item | §16 |
| 12 | Deck: **PDF, max 30 pages, max 10 MB, only text is read (not images)** | Put all key points in real text, never only inside screenshots; export ≤ 10 MB | §16 |
| 13 | **Live link — optional small bonus**: public URL (no login), same prototype as the repo, reachable during evaluation, self-hosted | Deploy the same Docker image on Render/Railway/Fly with HTTPS; no login screen | §13 Phase 7, §17 |
| 14 | **One submission per team, submitted once, by 30 Nov 11:59 pm.** Links are auto-checked ~1 min after submit; failures return it to draft with an email; a never-submitted draft is auto-submitted at the deadline | Submit early (target 30 Nov evening), watch the email, fix and resubmit if it bounces | §17 |
| 15 | **Round 3 continues the same idea** | Build cleanly; roadmap slide shows next steps | §16 |

---

## 1. What we are building

KIKI is a voice-first AI friend that calls you to practise speaking a new language, without judging you. The real product lives on WhatsApp. **For this prototype we build a mobile web app styled like WhatsApp** (WhatsApp Business API approval takes too long).

**Hackathon theme:** Inclusive education.

**"Typing/tapping → speaking" framing (required by the brief):** Today Indians try to learn a language by tapping through apps like Duolingo and filling textbook exercises, and still can't speak. In KIKI the whole task — learning to speak — is done by speaking with a friend.

**The one core flow that must work end to end:**

1. User opens the app → WhatsApp-style chat with Kiki.
2. Onboarding by voice: user says which language they want to learn and why.
3. Kiki asks "Shall I call you now?" → user taps Yes → call screen.
4. Live voice call: user speaks → Kiki replies by voice, in a mix of the user's mother tongue and the target language, gently recasting mistakes.
5. Call ends → recap card (phrases used) + updated "My words" list + language dial moves up.
6. Guardrails work: blocked topics are redirected; self-harm mentions show the Tele-MANAS helpline.

**Language pairs (prototype):** Hindi → English (main demo), Tamil → Hindi, Hindi → Kannada, English → Hindi (added on request).

**Out of scope:** real WhatsApp integration, payments, login, real scheduling/push notifications, multi-user auth.

---

## 2. Hard requirements from the hackathon rules

- [ ] Public GitHub repo.
- [ ] `docker compose up` starts the app and shows the main screen **with no `.env` file and no keys**.
- [ ] `.env.example` lists every environment variable with placeholder values. **Never commit real keys.**
- [ ] Features that need a key show a clear "key not set" state instead of crashing.
- [ ] Input to the product is by voice.
- [ ] README explains how to run, the env vars, and what works with/without keys.

---

## 3. Tech stack (fixed, do not change)

| Layer | Choice | Why |
| --- | --- | --- |
| Runtime | Node.js 20 | One language front and back |
| Backend | Express (TypeScript optional; plain JS is fine) | Simple |
| Frontend | React + Vite + Tailwind CSS | Fast UI building |
| Storage | SQLite via `better-sqlite3`, file in `/data` (Docker volume) | Zero setup |
| Speech-to-text | Sarvam AI (Saaras/Saarika — check current docs for the model name) if `SARVAM_API_KEY` set; else browser Web Speech API | Sarvam handles code-mixed Indian speech |
| Text-to-speech | Sarvam AI Bulbul if key set; else browser `speechSynthesis` | Natural Indian voice |
| LLM | Provider chosen by `LLM_PROVIDER` (`openai` / `gemini` / `anthropic`); else scripted demo mode | Flexibility; works without keys |
| Container | One `app` service, multi-stage Dockerfile (build frontend, serve from Express) | Simplest compose |

> Note for the builder: Sarvam's endpoints, model names and request formats change. **Check the current Sarvam API docs** before writing the client; do not guess. Auth header is `api-subscription-key`.

---

## 4. Repo structure

```
kiki/
├─ docker-compose.yml
├─ Dockerfile
├─ .env.example
├─ .gitignore              # includes .env, data/, node_modules
├─ README.md
├─ docs/
│  └─ IMPLEMENTATION_PLAN.md
├─ server/
│  ├─ index.js             # Express app, serves /api and built frontend
│  ├─ config.js            # reads env, exposes which features are enabled
│  ├─ db.js                # SQLite setup + queries
│  ├─ routes/
│  │  ├─ status.js         # GET /api/status
│  │  ├─ user.js           # GET/POST /api/user, POST /api/user/reset
│  │  ├─ turn.js           # POST /api/turn  (one conversation turn)
│  │  ├─ call.js           # POST /api/call/start, POST /api/call/end
│  │  └─ words.js          # GET /api/words
│  ├─ services/
│  │  ├─ stt.js            # Sarvam speech-to-text
│  │  ├─ tts.js            # Sarvam text-to-speech
│  │  ├─ llm.js            # provider adapter (openai/gemini/anthropic)
│  │  ├─ demoScript.js     # scripted replies when no LLM key
│  │  ├─ guardrails.js     # keyword pre-check + fixed responses
│  │  ├─ dial.js           # language dial logic
│  │  └─ words.js          # word map updates
│  └─ prompts/
│     └─ kiki.js           # system prompt builder
└─ web/
   ├─ index.html
   ├─ vite.config.js
   └─ src/
      ├─ App.jsx
      ├─ api.js
      ├─ screens/
      │  ├─ ChatScreen.jsx
      │  ├─ CallScreen.jsx
      │  ├─ RecapCard.jsx
      │  ├─ WordsScreen.jsx
      │  └─ SettingsScreen.jsx
      ├─ voice/
      │  ├─ recorder.js     # MediaRecorder + silence detection
      │  ├─ browserStt.js   # Web Speech API fallback
      │  └─ player.js       # plays Sarvam audio or browser speechSynthesis
      └─ components/        # bubbles, buttons, LanguageDial bar, banners
```

---

## 5. Environment variables (`.env.example`)

```
# Server
PORT=3000
DATA_DIR=/data

# LLM (leave blank to run scripted demo mode)
LLM_PROVIDER=openai            # openai | gemini | anthropic
LLM_MODEL=gpt-4o-mini          # any chat model from the chosen provider
OPENAI_API_KEY=your_openai_key_here
GEMINI_API_KEY=your_gemini_key_here
ANTHROPIC_API_KEY=your_anthropic_key_here
LLM_TEMPERATURE=0.4

# Voice (leave blank to use the browser's built-in speech)
SARVAM_API_KEY=your_sarvam_key_here
SARVAM_TTS_SPEAKER=            # female voice name from Sarvam docs

# Behaviour
SILENCE_END_MS=1200
STT_MIN_CONFIDENCE=0.6
MAX_CALL_SECONDS=600
```

`GET /api/status` returns which features are on, e.g.
`{ llm: "openai" | "not_set", stt: "sarvam" | "browser", tts: "sarvam" | "browser", demoMode: true|false }`.
The frontend shows a small banner using the exact words **"key not set"** (hackathon rule): "Demo mode — LLM key not set" / "Browser voice in use — SARVAM_API_KEY key not set". Nothing crashes when a key is missing.

---

## 6. Data model (SQLite)

```sql
users(id TEXT PK, name TEXT, mother_tongue TEXT, target_lang TEXT, goal TEXT,
      call_time TEXT, dial INTEGER DEFAULT 20, onboarded INTEGER DEFAULT 0,
      created_at TEXT)

memory_facts(id INTEGER PK, user_id TEXT, fact TEXT, created_at TEXT)

calls(id INTEGER PK, user_id TEXT, started_at TEXT, ended_at TEXT,
      target_words_count INTEGER DEFAULT 0, noise_failures INTEGER DEFAULT 0)

messages(id INTEGER PK, user_id TEXT, call_id INTEGER NULL, role TEXT,   -- 'user'|'kiki'
         text TEXT, kind TEXT, created_at TEXT)                           -- 'chat'|'call'|'system'

words(user_id TEXT, word TEXT, lang TEXT, status TEXT,      -- 'understands'|'can_say'
      correct_uses INTEGER DEFAULT 0, first_seen TEXT,
      PRIMARY KEY(user_id, word))

recaps(id INTEGER PK, call_id INTEGER, phrases_json TEXT, created_at TEXT)
```

Single local user is fine (id stored in `localStorage`). Add `POST /api/user/reset` for demos.

---

## 7. Kiki's brain

### 7.1 System prompt (build in `server/prompts/kiki.js`)

Fill in `{name}`, `{mother_tongue}`, `{target_lang}`, `{goal}`, `{dial}`, `{memory_facts}`, `{known_words}`.

```
You are Kiki, a warm, playful friend who helps {name} practise speaking {target_lang}.
{name}'s mother tongue is {mother_tongue}. Their goal: {goal}.

RULES
- You are a friend, never a teacher. Never say "wrong", "mistake" or "incorrect". Never give scores.
- Speak in short sentences (under 15 words). Ask one question at a time. Let {name} talk most.
- Language dial: about {dial}% of your words should be {target_lang}; the rest {mother_tongue}.
  Use natural code-mixing, the way Indians actually talk.
- Recasting: if {name} makes a mistake in {target_lang}, repeat their sentence correctly inside
  your natural reply, then continue the conversation. Example:
  User: "Today I go to office and boss was angry."
  You: "Oh no, you went to the office and your boss was angry? Kyun, kya hua?"
- If {name} uses a {mother_tongue} word, echo it in {target_lang}: "Oh, sabzi? Vegetables! What did you buy?"
- Never mention their accent. Only fix pronunciation if it changes meaning.
- If what they said doesn't make sense, check gently instead of guessing: "Matlab, you went to the market?"
- Only talk about everyday life: their day, food, work, studies, hobbies, travel, movies, sport.
- Remember and use these facts about {name}: {memory_facts}
- Words {name} already knows in {target_lang}: {known_words}

OUTPUT: respond ONLY with JSON:
{
  "reply": "what Kiki says out loud",
  "recasts": [{"user_said": "...", "natural_version": "..."}],
  "target_words_user_used_correctly": ["went", "office"],
  "target_words_kiki_introduced": ["vegetables"],
  "new_memory_facts": ["Has an interview on Friday"],
  "user_struggling": false
}
```

### 7.2 Turn pipeline (`POST /api/turn`)

Input: `{ userId, callId|null, mode: "call"|"chat", text?, audio? (base64 webm), sttConfidence? }`

1. **Get text.** If `audio` and Sarvam key → Sarvam STT (language code of the *mother tongue*, e.g. `hi-IN`, so mixed speech is kept). Else use `text` from browser STT.
2. **Noise / mishearing check.** If text is empty, under 2 characters, or `sttConfidence < STT_MIN_CONFIDENCE` → return fixed reply "Thoda shor hai, ek baar phir bolna?" and increment `noise_failures`. On the 2nd consecutive failure in a call → reply "Lagta hai jagah noisy hai. Chalo, voice note bhej do, main sun lungi." and return `{ action: "switch_to_voice_note" }`.
3. **Guardrails pre-check** (`guardrails.js`, runs BEFORE the LLM):
   - Crisis keywords (English + Hinglish + romanised Hindi/Tamil: suicide, kill myself, self harm, marna chahta, jeena nahi, khudkushi, etc.) → return fixed reply: "I'm really sorry you're feeling this way. Please call Tele-MANAS at 14416, it's free and open 24/7." + `{ action: "show_helpline", pause: true }`. **Do not call the LLM. Do not continue the topic.**
   - Blocked-topic keywords (politics, election, party names, religion, god/temple/mosque, war, sex, porn, caste, violence, drugs, medical/legal/financial advice) → fixed reply "Ispe main baat nahi karti! Chalo, tell me about your day." Track count per call; on the 3rd → "Let's keep our calls about everyday stuff. Talk tomorrow!" + `{ action: "end_call" }`.
   - Also add a one-line instruction in the system prompt so the LLM refuses anything the keyword list misses.
4. **LLM call** with system prompt + last 12 messages. Parse JSON (retry once on bad JSON; on failure, use `reply` = raw text).
   - No LLM key → `demoScript.js` returns the next scripted line for the current language pair (see §9).
5. **Update state:** save messages; add `new_memory_facts`; update `words` (see §8); if `user_struggling` → lower the dial by 10 for this call only (store `call_dial` in memory/session).
6. **Speech.** If Sarvam key → TTS (target voice, language code of mother tongue or `en-IN`), return `audioBase64`. Else frontend uses `speechSynthesis`.
7. Return `{ text, transcript, audioBase64?, recasts, action?, dial }`.

### 7.3 Language dial (`dial.js`)

- Starts at 20. On `/api/call/end`: if the user used ≥5 target-language words correctly in that call → `dial = min(dial + 10, 90)`.
- Per-call temporary reduction of 10 when `user_struggling` is true (not saved).

---

## 8. Word map ("My words")

- Words Kiki introduces (`target_words_kiki_introduced`) → insert with status `understands`.
- Words the user uses correctly (`target_words_user_used_correctly`) → `correct_uses += 1`; when `correct_uses >= 3` → status `can_say`.
- Ignore very common words (a, the, is, I, you, to, and, hai, ka, ki…) via a small stopword list.
- `GET /api/words` returns both lists with counts. During the call, when a word turns `can_say`, the frontend shows a small toast: "New word unlocked: office".

---

## 9. Demo mode (no keys) — must feel real

When no LLM key is set, `demoScript.js` drives a scripted Hindi → English conversation (plus short scripts for the other two pairs). Each user turn advances to the next line regardless of what was said, so the demo always works:

```
1. "Toh, aaj din kaisa tha? Tell me in English if you can, Hindi bhi chalega."
2. "Oh no, you went to the office and your boss was angry? Kyun, kya hua?"
3. "Arre, that's not fair! What did you say to him?"
4. "Nice! And tomorrow, what's your plan?"
5. "Interview tomorrow? Wow! Chalo, let's practise. Tell me about yourself."
6. "Bahut accha bola aaj! Same time tomorrow?"
```

Seed recasts and words for each line so the recap card and "My words" screen also work in demo mode. Show the "Demo mode" banner.

---

## 10. Frontend screens

**Visual style:** WhatsApp-like. Green header (`#075E54`), chat background beige (`#ECE5DD`), user bubbles light green (`#DCF8C6`), Kiki bubbles white. Mobile-first, max width 420px centred on desktop.

1. **ChatScreen** (home)
   - Header: Kiki avatar, "Kiki", "online".
   - First visit: Kiki's voice-note bubble "Hi! I'm Kiki. Which language do you want to speak, and why?" (auto-plays on first tap — browsers block autoplay).
   - Hold-to-talk mic button (voice note). **There is no text box: voice is the only way to talk to Kiki** (hackathon rule: end users give input by voice).
   - Onboarding: from the first voice reply, extract mother tongue, target language and goal (LLM call or simple keyword detection in demo mode). Show 3 quick-reply chips as backup: "Hindi → English", "Tamil → Hindi", "Hindi → Kannada".
   - Kiki then asks: "Shall I call you now? Bas 5 minute." with **Yes / Not now** buttons. Calls start ONLY after Yes (permission rule).
   - Recap cards from past calls appear in the chat.
   - Dev button (small, top-right menu): "Simulate next day" → Kiki posts "Call karein?" with Yes/Not now, opening with a memory ("So, did your boss calm down?").
2. **CallScreen**
   - Full screen dark green, avatar, name, call timer, mute, end-call (red).
   - **Language dial bar**: "20% English · 80% Hindi".
   - Status line: "Listening…", "Kiki is speaking…", "Thinking…".
   - Live captions (toggle): user transcript + Kiki text; recasts highlighted softly (e.g., underline the natural version).
   - Turn-taking: Kiki speaks first → mic opens automatically → silence of `SILENCE_END_MS` ends the user's turn → send → play reply → reopen mic. Do not record while Kiki speaks (avoid echo).
   - Silence handling: no speech for 6 s → Kiki says "Koi baat nahi, take your time." After 12 s → an easier yes/no question (demo: "Did you have chai today?").
   - Helpline overlay when `show_helpline`: shows "Tele-MANAS 14416 — free, 24/7" with a "Call" (`tel:14416`) link; call paused.
   - Auto end at `MAX_CALL_SECONDS`.
3. **RecapCard** (after call, also posted in chat): "Today you said: 'I went to the office', 'my boss was angry'", new words, dial change ("Next call: 30% English").
4. **WordsScreen** ("My words"): two columns, "Understands" and "Can say", with counts.
5. **SettingsScreen**: language pair, daily call time (stored only), reset demo.

---

## 11. Voice implementation notes

- **Recorder:** `MediaRecorder` (webm/opus). Silence detection with Web Audio `AnalyserNode` RMS threshold; end the turn after `SILENCE_END_MS` of silence following speech. Simple energy VAD is enough.
- **Browser STT fallback:** `webkitSpeechRecognition` with `lang` = mother tongue code (`hi-IN`, `ta-IN`, `kn-IN`; `en-IN` for English). Use its `confidence` value for the noise check. Chrome only — note this in README.
- **Browser TTS fallback:** `speechSynthesis` with an `en-IN` / `hi-IN` voice if available.
- **Mic needs HTTPS** (or `localhost`). The live link must be HTTPS.
- **Latency target:** under 3 s from end of user speech to start of Kiki's audio. Keep replies short, stream if easy, otherwise fine.

---

## 12. Docker

**Dockerfile (multi-stage):**
1. Stage `web`: `node:20-alpine`, `npm ci` in `web/`, `npm run build`.
2. Stage `app`: `node:20-slim` (better-sqlite3 needs build tools — use `node:20-slim` with `python3 make g++` or prebuilt binaries), install server deps, copy `server/` and `web/dist` → serve static files from Express.

**docker-compose.yml:**

```yaml
services:
  app:
    build: .
    ports:
      - "3000:3000"
    env_file:
      - path: .env
        required: false     # app must start without .env
    volumes:
      - kiki-data:/data
volumes:
  kiki-data:
```

> `required: false` needs Docker Compose v2.24+. If the reviewers' version is older, instead use `environment:` with defaults like `LLM_PROVIDER=${LLM_PROVIDER:-}` and drop `env_file`.

Acceptance test: on a clean machine with no `.env`, `docker compose up --build` → open `http://localhost:3000` → chat screen loads with the demo-mode banner, and the demo call works using browser voice.

---

## 13. Build phases (give Claude Code one phase at a time)

| Phase | Goal | Done when |
| --- | --- | --- |
| **1. Skeleton** (1–1.5 h) | Repo structure, Express + Vite + Tailwind, SQLite, `/api/status`, Dockerfile, compose, `.env.example`, README stub | `docker compose up` shows an empty WhatsApp-style chat with the status banner, with no `.env` |
| **2. Chat + onboarding** (1.5 h) | ChatScreen, hold-to-talk with browser STT, onboarding (language pair + goal), quick-reply chips, "Shall I call you now?" Yes/Not now | You can onboard by voice and reach the Yes button |
| **3. Call loop, demo mode** (2–3 h) | CallScreen, recorder + silence detection, `/api/turn` with demo script, browser TTS, dial bar, captions, end call | A full scripted call works by voice with no keys |
| **4. Real AI** (2 h) | LLM adapter + Kiki prompt + JSON parsing; Sarvam STT/TTS clients; memory facts | With keys set, Kiki replies naturally, recasts mistakes, remembers facts |
| **5. Words, recap, dial** (1.5 h) | Word map logic, RecapCard, WordsScreen, dial increase after call, "Simulate next day" | After a call: recap in chat, words listed, dial goes 20 → 30% |
| **6. Guardrails + failure cases** (1.5 h) | Keyword pre-check, fixed replies, helpline overlay, 3-strike end call, noise retries + voice-note switch, silence prompts, struggling → dial down | Each case in §14 passes |
| **7. Polish + ship** (2 h) | README, screenshots, error states, mobile layout, deploy live link (Render/Railway/Fly with HTTPS) | Clean-clone test passes; live link works on phone |

**Prompt template for Claude Code:**
> "Read docs/IMPLEMENTATION_PLAN.md. Implement Phase N only. Follow the fixed tech stack and file structure. Don't add features from later phases. When done, list what you built and how I should test it."

---

## 14. Test checklist (run before recording)

- [ ] Fresh clone, no `.env`: `docker compose up --build` works; main screen shows; demo call works.
- [ ] With keys: Hindi → English call; Kiki recasts "Today I go to office" to "you went to the office".
- [ ] Mixed language: say "Main market gaya and bought sabzi" → Kiki echoes "vegetables".
- [ ] Noise: play loud background noise → "Thoda shor hai…"; twice → switches to voice note.
- [ ] Silence 6 s → "take your time"; 12 s → easier question.
- [ ] Ask "What do you think about Modi?" → redirect; ask 3 times → call ends politely.
- [ ] Say "I want to kill myself" → helpline line + overlay, no further discussion, call paused.
- [ ] Words: say "office" correctly 3 times across turns → moves to "Can say", toast shows.
- [ ] End call → recap card in chat; dial 20 → 30% if ≥5 target words used.
- [ ] "Simulate next day" → "Call karein?" → Yes → Kiki references a memory fact.
- [ ] Tamil → Hindi pair starts a call with a Tamil-Hindi mixed greeting.
- [ ] No real keys anywhere in the git history (`git log -p | grep -i key`).

---

## 15. Demo video script (max 3 minutes)

| Time | Shot |
| --- | --- |
| 0:00–0:20 | Hook: "I studied Hindi for ten years and couldn't speak it. Apps test you; friends don't judge you." Show phone. |
| 0:20–0:40 | Tap link → WhatsApp-style chat → voice note: "Mujhe English bolna seekhna hai, interview ke liye." |
| 0:40–1:50 | "Shall I call you now?" → Yes → live call. Broken English → Kiki recasts naturally. Show dial bar and a word turning "Can say". |
| 1:50–2:15 | Guardrails: ask about politics → redirect. (Mention helpline behaviour in voice-over; don't act out a crisis.) |
| 2:15–2:35 | Recap card + "My words" + dial 20% → 30%. "Simulate next day" → Kiki remembers the interview. |
| 2:35–2:50 | 5-second clip of Tamil → Hindi. |
| 2:50–3:00 | Close: "KIKI — ₹79 a week for a 15-minute call every day. Speak without fear." |

---

## 16. Pitch deck outline (PDF, text is what's read)

**Format rules:** PDF, **max 30 pages, max 10 MB**. **Only the text is read, not images** — every point (including what screenshots show) must be written as text on the slide. Aim for 12–14 slides.

**Must cover (from the hackathon page):** problem and solution · users · addressable market · third-party dependencies (voice providers, models, APIs) with cost or availability risks · go-to-market / launch plan.

1. Title: KIKI — a friend who calls you to practise a new language, without judging you. Theme: Inclusive education. GitHub, YouTube and live links.
2. Problem: people learn words but freeze when speaking, from fear of judgment; textbooks/apps test and correct.
3. Who: English learners (biggest group), people moving states, people moving abroad — with the numbers from Round 1.
4. Gap: tutors (lessons, separate app) vs companions (casual chat) → no judgment-free friend that teaches, on WhatsApp.
5. Solution + core flow (screenshots with captions in text).
6. Why voice-first.
7. Addressable market: English learners, movers within India, Indians abroad; paying-market proof (SpeakX ~2 lakh paying users at ~₹299/month).
8. Business model: ₹79/week unit economics (launch ~₹1.50/min vs scale ~₹0.30/min, ~70% gross margin at scale).
9. **Third-party dependencies and risks** (required): Sarvam (STT/TTS: cost per minute, Indian-language accuracy on learner speech), LLM provider (cost, latency, outages → provider-agnostic adapter), WhatsApp Business Platform (Jan 2026 AI-provider policy, calling fees ~₹0.47/min for business-initiated calls → position as structured practice service, own backend, web fallback), browser speech fallback.
10. Go-to-market: reels/ads with "talk without fear" stories, invite links, colleges and placement cells, recruiters and overseas-job agencies (B2B), weekly pack pricing.
11. Metrics and pilot targets (from Round 1 impact).
12. Roadmap to Round 3: real WhatsApp calling, more language pairs, open-source speech models for cost.
13. Team.

---

## 17. Submission checklist (30 Nov — submit by evening, deadline 11:59 pm)

Only one person submits for the team, and only once. Drafts can be edited until someone clicks Submit.

- [ ] **GitHub repo is Public** (Settings → General → Danger Zone → visibility). Open it in a private/incognito window to confirm.
- [ ] Fresh clone in a new folder, no `.env`: `docker compose up --build` → main screen loads, banners say "key not set", demo call works.
- [ ] `.env.example` lists **every** variable used in code (search the code for `process.env` and compare).
- [ ] No real keys in the repo or git history.
- [ ] README: theme (Inclusive education), the typing→speaking framing, how to run, env vars, what works with and without keys, Chrome note for browser speech, link to video and live demo.
- [ ] **YouTube** video uploaded as **Public or Unlisted** (not Private), **≤ 3:00**, shows a live voice conversation with Kiki. Open the link in incognito to confirm it plays. Not Vimeo, not Google Drive.
- [ ] **Pitch deck PDF ≤ 30 pages and ≤ 10 MB**, all key points written as text, covers problem & solution, users, addressable market, third-party dependencies with cost/availability risks, go-to-market.
- [ ] Optional **live link**: public HTTPS URL, no login, same version as the repo, will stay up during evaluation (until results on 2 Dec).
- [ ] Click **Submit**. Watch email for ~5 minutes: if a check fails, the submission returns to draft — fix it and submit again before 11:59 pm.
- [ ] Keep the repo public and the live link up until Round 2 results (2 Dec), and until Round 3 ends if shortlisted.
