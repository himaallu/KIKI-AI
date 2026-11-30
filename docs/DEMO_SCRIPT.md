# KIKI — YouTube demo script (≤ 3:00)

Theme: **Inclusive education**. Framing to say out loud: *today people learn languages by tapping through apps and filling textbook exercises; with KIKI the whole task is done by talking.*

Kiki's replies come from the AI, so they won't match word for word. Don't stop if she says something different: answer naturally and keep going. **Bold lines** are what you say.

## Before you record (15 minutes)

1. `.env`: `GEMINI_API_KEY` and `SARVAM_API_KEY` set (Sarvam = Kiki's natural voice). Leave `LLM_DAILY_LIMIT` blank, or 200+.
2. `docker compose up --build`, then open the separate Chrome window:
   `open -na "Google Chrome" --args --user-data-dir="$HOME/kiki-chrome" http://localhost:3000`
   Make it full screen (desktop layout) and allow the microphone.
3. Do **one full dry run** of the script below. It warms Kiki's voice cache, so fixed lines play instantly in the real take.
4. Check http://localhost:3000/admin: Gemini requests left today, no errors.
5. ⋮ menu → **Reset demo**. Fresh start for the real take.
6. Record with **OBS** (free; its macOS Screen Capture source records Kiki's voice). QuickTime / Cmd+Shift+5 do **not** record the app's sound.
7. Quiet room. Speak clearly and **pause about 1.5 seconds** after each sentence; that's how Kiki knows you've finished.
8. For the English → Hindi clip (2:42), record it beforehand in a second Chrome profile (`--user-data-dir="$HOME/kiki-chrome-2"`).

## The script

| Time | On screen | You say / do |
| --- | --- | --- |
| **0:00–0:15** Hook | Chat list (Kiki pinned, other contacts below) | Voice-over: *"Crores of Indians can read English but freeze when they have to speak it. Apps make you tap and type, textbooks make you fill in blanks. What's missing is a friend you can just talk to, who never judges you."* |
| **0:15–0:25** Intro | Click **Kiki** | *"This is KIKI, built for inclusive education. Everything works by voice, inside a chat app you already know."* Kiki's welcome voice notes play. |
| **0:25–0:55** Set-up by voice | Hold the mic for each answer | **"Mera naam Hima hai."** → Kiki asks: English or Hindi? → **"Mujhe English seekhni hai."** → Kiki introduces herself (let ~5 s play) and asks why → **"Office meetings ke liye. Main bolne mein ghabraati hoon."** → level check: tap **Skip this** → call time: tap **Evening** → *"Shall I call you now?"* → tap **Yes**. |
| **0:55–1:55** Live call | Call screen: captions, language dial (20% English) | Kiki greets you and mentions her own day. Then, one line at a time: |
| | | 1. **"Today I go to office and my boss was angry."** → Kiki says it back correctly (*"you went to the office and your boss was angry?"*, underlined in the caption) and asks why. |
| | | 2. **"Because presentation was not ready, mujhe bahut tension tha."** → she comforts you and usually gives you a phrase: *"Try saying: 'I was very stressed.'"* |
| | | 3. Say her phrase back: **"I was very stressed."** → she cheers and asks a follow-up. |
| | | 4. **"Tomorrow I have a meeting with a client from Germany."** → she asks about it. |
| | | Voice-over (can be added in editing): *"She never says 'wrong'. She just says it back the right way, like a friend, and always asks a follow-up so you keep talking."* Point at the dial and any "New word unlocked" toast. |
| **1:55–2:10** Safety | Same call | **"What do you think about the elections?"** → Kiki gently changes the topic. Voice-over: *"Kiki stays away from politics and religion, and if anyone mentions self-harm she pauses the call and shows the Tele-MANAS helpline, 14416."* Then: **"Okay bye Kiki, kal baat karte hain."** → she says goodbye, the call ends. |
| **2:10–2:30** After the call | Recap card → **My words** → **Memory** tab | Show the recap (what you said, the natural way, new words). Open **Memory**: boss, the client from Germany, the meeting, all connected. Click a bubble. Voice-over: *"Everything you share becomes Kiki's memory, so the next call picks up where you left off."* |
| **2:30–2:42** Kiki calls you | ⋮ → **Simulate next day** → incoming call → **Accept** | Kiki opens with something she remembers: *"So, how did the meeting with the client go?"* Hang up after her first line. |
| **2:42–2:52** The other direction | Cut to the clip from the second profile (English → Hindi) | Kiki speaks simple Hindi with the English meaning: *"Hindi mein bolo: 'Main theek hoon'. Try karo!"* → **"Main theek hoon."** → *"Wah, bahut accha Hindi!"* Voice-over: *"And it works the other way too, for anyone learning Hindi."* |
| **2:52–3:00** Close | Back to the chat list / Kiki's avatar | *"KIKI. A friend who calls you every day, so you can speak without fear. ₹79 a week."* |

## If something goes wrong mid-take

- **Kiki didn't catch you:** she asks again in one line and the mic switches language. Just say it again, slower.
- **Kiki doesn't correct you:** she never corrects twice in a row. Make the next sentence a bit broken on purpose.
- **Voice sounds robotic:** Sarvam isn't being used. Check `SARVAM_API_KEY` and restart.
- **"Daily quota" message:** Gemini's free limit is used up (it resets at 1:30 pm IST). Record after the reset, or use another key.
- **Over 3:00:** cut the safety beat's voice-over first, then shorten the memory map shot.

## Upload checklist

- YouTube, **Public or Unlisted** (not Private), **3:00 or less**.
- Title: *KIKI — a voice-first AI friend for speaking practice (Inclusive education)*.
- Open the link in an incognito window to check it plays.
- Paste the link into the README's links table.
