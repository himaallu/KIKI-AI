import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ChatHeader from '../components/ChatHeader.jsx';
import StatusBanner from '../components/StatusBanner.jsx';
import MicButton from '../components/MicButton.jsx';
import MessageBubble, { PendingBubble } from '../components/MessageBubble.jsx';
import QuickReplies from '../components/QuickReplies.jsx';
import Toast from '../components/Toast.jsx';
import VoicePicker from '../components/VoicePicker.jsx';
import UsageSheet from '../components/UsageSheet.jsx';
import HelplineOverlay from '../components/HelplineOverlay.jsx';
import { browserSttSupported } from '../voice/browserStt.js';
import * as player from '../voice/player.js';

const MIC_LANGS = [
  { code: 'hi-IN', label: 'हिंदी', name: 'Hindi' },
  { code: 'en-IN', label: 'English', name: 'English' },
  { code: 'ta-IN', label: 'தமிழ்', name: 'Tamil' },
  { code: 'kn-IN', label: 'ಕನ್ನಡ', name: 'Kannada' },
];

const PAIR_CHIPS = [
  { value: 'hi-en', label: 'Hindi → English' },
  { value: 'ta-hi', label: 'Tamil → Hindi' },
  { value: 'hi-kn', label: 'Hindi → Kannada' },
  { value: 'en-hi', label: 'English → Hindi' },
];

const TIME_CHIPS = [
  { value: '08:00', label: 'Morning' },
  { value: '18:30', label: 'Evening' },
  { value: '21:00', label: 'Night' },
  { value: 'skip', label: 'Skip' },
];

const GOAL_CHIPS = [
  { value: 'interview', label: 'Job interview' },
  { value: 'work', label: 'Work' },
  { value: 'abroad', label: 'Moving abroad' },
  { value: 'studies', label: 'Studies' },
];

// localStorage can throw (private mode, blocked storage): never let that break the chat.
const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v == null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* ignore */
    }
  },
};

function usePlayer() {
  const [state, setState] = useState({ playingId: null, progress: 0 });
  useEffect(() => player.subscribe(setState), []);
  return state;
}

function useElapsed(running) {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    if (!running) return undefined;
    const t0 = performance.now();
    setMs(0);
    const t = setInterval(() => setMs(performance.now() - t0), 200);
    return () => clearInterval(t);
  }, [running]);
  return ms;
}

export default function ChatScreen({ status, statusError, usage, user, messages, pending, onSend, onReset, onStartCall, onOpenWords, onNextDay, onOpenSettings, voicePickerRequest, onBack }) {
  const { playingId, progress } = usePlayer();
  const [toast, setToast] = useState(null);
  const [recording, setRecording] = useState(false);
  const [voicePickerOpen, setVoicePickerOpen] = useState(false);
  const [usageOpen, setUsageOpen] = useState(false);
  // Settings → "Choose voice" opens the picker here.
  useEffect(() => {
    if (voicePickerRequest) setVoicePickerOpen(true);
  }, [voicePickerRequest]);
  const [helpline, setHelpline] = useState(null);
  const [interim, setInterim] = useState('');
  const [micLang, setMicLang] = useState(() => store.get('kiki_mic_lang', null));
  const elapsed = useElapsed(recording);
  const endRef = useRef(null);
  const toastTimer = useRef(null);
  const unlocked = useRef(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const unlock = () => {
    unlocked.current = true;
    setAudioUnlocked(true);
  };

  const heardKey = `kiki_heard_${user?.id}`;
  const [heard, setHeard] = useState(() => new Set(store.get(heardKey, [])));
  useEffect(() => setHeard(new Set(store.get(heardKey, []))), [heardKey]);

  const markHeard = useCallback(
    (ids) => {
      setHeard((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.add(id));
        store.set(heardKey, [...next].slice(-200));
        return next;
      });
    },
    [heardKey],
  );

  const showToast = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  // Mic language: what the user picked; otherwise:
  // during setup, before the language is known, Hindi. After setup, like on calls: the mother
  // tongue at a low dial, the new language once Kiki speaks mostly that.
  const defaultLang =
    user?.step === 'level' && user?.targetCode
      ? user.targetCode // the level check is spoken in the language being learned
      : user?.step === 'ready' && user?.targetCode && (user.dial ?? 20) > 40
        ? user.targetCode
        : user?.motherCode || 'hi-IN';
  const lang = micLang || defaultLang;
  const langInfo = MIC_LANGS.find((l) => l.code === lang) || MIC_LANGS[0];
  const cycleLang = () => {
    const next = MIC_LANGS[(MIC_LANGS.findIndex((l) => l.code === lang) + 1) % MIC_LANGS.length];
    setMicLang(next.code);
    store.set('kiki_mic_lang', next.code);
    showToast(`Kiki will listen for ${next.name}`);
  };

  const playMessages = useCallback(
    (list) => {
      const voiced = list.filter((m) => m.role === 'kiki' && m.meta?.voice);
      if (!voiced.length) return;
      player.play(voiced.map((m) => ({ id: m.id, text: m.text })));
      markHeard(voiced.map((m) => m.id));
    },
    [markHeard],
  );

  // Kiki's newest voice notes nobody has heard yet (e.g. the greeting on first visit).
  const unheardTail = useMemo(() => {
    const tail = [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.role !== 'kiki') break;
      if (!m.meta?.voice) continue; // call logs etc. aren't voice notes
      if (heard.has(m.id)) break;
      tail.unshift(m);
    }
    return tail;
  }, [messages, heard]);

  // Browsers block audio until the first tap: play unheard notes on the first tap anywhere.
  useEffect(() => {
    if (unlocked.current || !unheardTail.length) return undefined;
    const onFirstTap = (e) => {
      unlock();
      document.removeEventListener('pointerdown', onFirstTap, true);
      if (e.target.closest?.('[data-noautoplay]')) return;
      playMessages(unheardTail);
    };
    document.addEventListener('pointerdown', onFirstTap, true);
    return () => document.removeEventListener('pointerdown', onFirstTap, true);
  }, [unheardTail, playMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, pending, recording]);

  useEffect(() => () => player.stop(), []);

  useEffect(
    () =>
      player.onPlaybackError(({ reason }) =>
        showToast(
          reason === 'blocked'
            ? 'Your browser blocked Kiki’s voice. Tap ▶ on the voice note to play it.'
            : reason === 'natural_busy'
              ? 'Kiki’s natural voice is busy (Gemini’s free tier allows 3 lines a minute), so some lines use the browser voice.'
              : reason === 'engine_stuck'
              ? 'Chrome’s speech engine is stuck. Quit Chrome completely (Cmd+Q on Mac), reopen it and try again.'
              : 'Couldn’t play Kiki’s voice note. Tap ▶ to try again, or read the text.',
        ),
      ),
    [showToast],
  );

  const send = async (body) => {
    unlock();
    try {
      const res = await onSend(body);
      playMessages(res.messages || []);
      if (res.action === 'start_call') onStartCall?.();
      if (res.action === 'show_helpline') setHelpline(res.helpline || { name: 'Tele-MANAS', number: '14416' });
    } catch {
      showToast('Could not reach Kiki. Check the server and try again.');
    }
  };

  const liveOfferId = useMemo(() => {
    const last = [...messages].reverse().find((m) => m.meta?.offer === 'call');
    return last && !last.meta.answered ? last.id : null;
  }, [messages]);

  const step = user?.step;
  const chips =
    step === 'language'
      ? { label: 'Or tap your language pair:', options: PAIR_CHIPS, pick: (v) => send({ pair: v }) }
      : step === 'goal'
        ? { label: 'Why do you want to learn?', options: GOAL_CHIPS, pick: (v) => send({ goal: v }) }
        : step === 'level'
          ? { label: 'Not now?', options: [{ value: 'skip', label: 'Skip this' }], pick: () => send({ level: 'skip' }) }
          : step === 'calltime'
            ? { label: 'Or tap a time:', options: TIME_CHIPS, pick: (v) => send({ callTime: v }) }
            : null;

  const hint = !browserSttSupported
    ? 'Type a message (voice needs Chrome)'
    : {
        name: 'Type your name, or hold the mic',
        language: 'Which language, and why?',
        goal: 'Why do you want to learn?',
        level: `Talk about your day in ${user?.target_lang || 'it'}`,
        calltime: 'When should Kiki call?',
      }[step] || 'Type a message or hold the mic';
  const [draft, setDraft] = useState('');
  const sendTyped = (e) => {
    e?.preventDefault();
    const t = draft.trim();
    if (!t || pending || !user) return;
    setDraft('');
    player.stop();
    send({ text: t.slice(0, 1000), typed: true, sttLang: lang });
  };

  const seconds = Math.floor(elapsed / 1000);

  return (
    <div className="relative flex h-full flex-col">
      <ChatHeader
        subtitle={pending ? 'recording audio…' : 'online'}
        onBack={onBack}
        onCall={user?.step === 'ready' ? () => onStartCall?.() : undefined}
        menu={[
          ...(user?.step === 'ready' ? [{ label: 'My words', onClick: () => onOpenWords?.() }] : []),
          { label: 'Settings', onClick: () => onOpenSettings?.() },
          { label: 'Kiki’s voice', onClick: () => setVoicePickerOpen(true) },
          ...(status?.llm && status.llm !== 'not_set'
            ? [{ label: `${{ gemini: 'Gemini', openai: 'OpenAI', anthropic: 'Claude' }[status.llm] || 'AI'} usage`, onClick: () => setUsageOpen(true) }]
            : []),
          ...(user?.step === 'ready'
            ? [
                {
                  label: 'Simulate next day (demo)',
                  onClick: async () => {
                    try {
                      const res = await onNextDay();
                      if (!res.ringing) playMessages(res.messages || []); // while ringing, the call screen speaks instead
                    } catch {
                      showToast('Couldn’t reach Kiki. Check the server and try again.');
                    }
                  },
                },
              ]
            : []),
          { label: 'Reset demo', onClick: onReset },
        ]}
      />
      <StatusBanner status={status} error={statusError} usage={usage} />

      <main className="chat-wallpaper flex-1 overflow-y-auto px-3 py-3 md:px-[6%] lg:px-[9%]" aria-label="Chat with Kiki">
        <div className="flex flex-col gap-1.5">
          <div className="mx-auto mb-1 w-fit rounded-md bg-white/90 px-3 py-1 text-xs text-wa-muted shadow-sm">Today</div>
          <div className="mx-auto mb-2 max-w-[90%] rounded-md bg-wa-notice px-3 py-2 text-center text-xs leading-snug text-[#54656F] shadow-sm">
            Kiki is your practice friend. No scores, no judging — just talk.
          </div>

          {messages.map((m) => (
            <div key={m.id} className="flex flex-col" data-noautoplay={m.role === 'kiki' ? '' : undefined}>
              <MessageBubble
                message={m}
                playing={playingId === m.id}
                progress={progress}
                onPlay={(msg) => (playingId === msg.id ? player.stop() : playMessages([msg]))}
                liveOfferId={pending ? null : liveOfferId}
                onAnswerOffer={(msg, ans) => send({ action: ans === 'yes' ? 'call_yes' : 'call_not_now', messageId: msg.id })}
                onOpenWords={onOpenWords}
              />
            </div>
          ))}
          {pending && <PendingBubble />}
          <div ref={endRef} />
        </div>
      </main>

      {!recording && unheardTail.length > 0 && !audioUnlocked && (
        <div className="pointer-events-none absolute inset-x-0 top-32 z-10 flex justify-center">
          <div className="animate-pulse rounded-full bg-wa-header/90 px-3 py-1.5 text-xs text-white shadow">
            🔊 Tap anywhere to hear Kiki
          </div>
        </div>
      )}

      {chips && !recording && (
        <QuickReplies label={chips.label} options={chips.options} onPick={chips.pick} disabled={pending} />
      )}

      <form onSubmit={sendTyped} className="flex items-center gap-2 bg-wa-panel px-3 pt-2 pb-safe md:px-4" data-noautoplay="">
        <div className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-full bg-white px-3">
          {recording ? (
            <>
              <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-red-500" aria-hidden="true" />
              <span className="shrink-0 text-sm tabular-nums text-wa-ink">
                {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
              </span>
              <span className="truncate text-sm text-wa-muted">{interim || 'Listening… let go to send'}</span>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={cycleLang}
                className="shrink-0 rounded-full bg-[#E7F5F2] px-2.5 py-1 text-xs font-semibold text-wa-teal"
                aria-label={`Kiki listens for ${langInfo.name}. Tap to change.`}
                title="Language Kiki listens for"
              >
                {langInfo.label}
              </button>
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={hint}
                maxLength={1000}
                enterKeyHint="send"
                autoComplete="off"
                className="min-w-0 flex-1 bg-transparent text-[15px] text-wa-ink outline-none placeholder:text-wa-muted"
                aria-label="Type a message"
              />
            </>
          )}
        </div>
        {draft.trim() && !recording ? (
          <button
            type="submit"
            disabled={pending || !user}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-wa-accent text-white shadow-md disabled:opacity-50"
            aria-label="Send"
          >
            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
              <path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z" />
            </svg>
          </button>
        ) : (
        <MicButton
          lang={lang}
          disabled={pending || !user}
          onStart={() => {
            player.stop(); // never record while Kiki is talking
            setInterim('');
            setRecording(true);
          }}
          onInterim={setInterim}
          onCancel={() => setRecording(false)}
          onError={showToast}
          onResult={({ text, confidence, durationMs }) => {
            setRecording(false);
            send({ text, sttConfidence: confidence, sttLang: lang, durationMs: Math.round(durationMs) });
          }}
        />
        )}
      </form>

      <VoicePicker open={voicePickerOpen} onClose={() => setVoicePickerOpen(false)} status={status} />
      <UsageSheet open={usageOpen} onClose={() => setUsageOpen(false)} />
      <HelplineOverlay helpline={helpline} onClose={() => setHelpline(null)} />
      <Toast message={toast} />
    </div>
  );
}
