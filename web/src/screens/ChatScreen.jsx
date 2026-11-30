import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ChatHeader from '../components/ChatHeader.jsx';
import StatusBanner from '../components/StatusBanner.jsx';
import MicButton from '../components/MicButton.jsx';
import MessageBubble, { PendingBubble } from '../components/MessageBubble.jsx';
import QuickReplies from '../components/QuickReplies.jsx';
import Toast from '../components/Toast.jsx';
import PracticeVoices, { voices, voiceFor } from '../components/PracticeVoices.jsx';
import VoicePicker from '../components/VoicePicker.jsx';
import UsageSheet from '../components/UsageSheet.jsx';
import HelplineOverlay from '../components/HelplineOverlay.jsx';
import { browserSttSupported } from '../voice/browserStt.js';
import { speechUrl, playableNote } from '../voice/speechUrl.js';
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

export default function ChatScreen({ status, statusError, usage, user, messages, pending, onSend, onReset, onUserChange, onStartCall, onOpenWords, onNextDay, onOpenSettings, voicePickerRequest }) {
  const { playingId, progress, source } = usePlayer();
  const provider = { elevenlabs: 'ElevenLabs', sarvam: 'Sarvam' }[status?.tts];
  const sample = messages.findLast(m => m.role === 'kiki' && m.meta?.voice);
  const [toast, setToast] = useState(null);
  const [cloudMic, setCloudMic] = useState(() => store.get('kiki_cloud_mic', false));
  const cloudAvailable = status?.tts === 'elevenlabs' && typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  const [draft, setDraft] = useState('');
  const [micError, setMicError] = useState('');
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

  // Mic language: what the user picked; otherwise Indian English when English is part of their
  // pair (it keeps English speech in English letters and copes with Hinglish), else their mother
  // tongue; Hindi before onboarding.
  const defaultLang = user?.motherCode === 'en-IN' || user?.targetCode === 'en-IN' ? 'en-IN' : user?.motherCode || 'hi-IN';
  const lang = micLang || defaultLang;
  const langInfo = MIC_LANGS.find((l) => l.code === lang) || MIC_LANGS[0];
  const cycleLang = () => {
    const next = MIC_LANGS[(MIC_LANGS.findIndex((l) => l.code === lang) + 1) % MIC_LANGS.length];
    setMicLang(next.code);
    store.set('kiki_mic_lang', next.code);
    showToast(`Kiki will listen for ${next.name}`);
  };

  const playMessages = useCallback(
    (list, timing) => {
      const voiced = list.filter((m) => m.role === 'kiki' && m.meta?.voice);
      if (!voiced.length) return;
      const local = status?.localHindiVoices && voiceFor(user) !== 'provider';
      player.play(voiced.flatMap(m => playableNote(user.id, m, local || ['elevenlabs','sarvam'].includes(status?.tts), local, timing)));
      markHeard(voiced.map((m) => m.id));
    },
    [markHeard, status?.tts, status?.localHindiVoices, user],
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
    if (user?.step !== 'ready' || unlocked.current || !unheardTail.length) return undefined;
    const onFirstTap = (e) => {
      unlock();
      document.removeEventListener('pointerdown', onFirstTap, true);
      if (e.target.closest?.('[data-noautoplay]')) return;
      playMessages(unheardTail);
    };
    document.addEventListener('pointerdown', onFirstTap, true);
    return () => document.removeEventListener('pointerdown', onFirstTap, true);
  }, [unheardTail, playMessages, user?.step]);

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
            : reason === 'engine_stuck'
              ? 'Chrome’s speech engine is stuck. Quit Chrome completely (Cmd+Q on Mac), reopen it and try again.'
              : 'Couldn’t play Kiki’s voice note. Tap ▶ to try again, or read the text.',
        ),
      ),
    [showToast],
  );

  const send = async (body, timing) => {
    unlock();
    try {
      if (timing) timing.transcribed = performance.now();
      const res = await onSend(body);
      if (timing) timing.reply = performance.now();
      if (user?.step === 'ready' || (body.text && body.input !== 'typed')) playMessages(res.messages || [], timing);
      if (res.action === 'start_call') onStartCall?.(Boolean(cloudAvailable && cloudMic));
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
  const options = {
    profession: ['Student', 'Working professional', 'Prefer not to say'],
    proficiency: ['Starting out', 'Basic conversation', 'Comfortable'],
    minutes: ['5 minutes', '10 minutes', '15 minutes', '20 minutes'],
  };
  const topic = { language: 'Your languages', profession: 'Daily life', goal: 'Your purpose', proficiency: 'Speaking comfort', minutes: 'Daily practice' };
  const lastReply = messages.at(-1)?.meta;
  const chips = lastReply?.practiceInvite && !lastReply.answered ? {
    options: [{value:'Yes, please', label:'Try the phrase'}, {value:'Maybe later', label:'Maybe later'}],
    pick: text => send({text, input:'typed'}),
  } : lastReply?.listening || lastReply?.freeReply ? null :
    step === 'language'
      ? { label: 'Or tap your language pair:', options: PAIR_CHIPS, pick: (v) => send({ pair: v }) }
      : step === 'goal'
        ? { label: 'Why do you want to learn?', options: GOAL_CHIPS, pick: (v) => send({ goal: v }) }
        : options[step] ? { options: options[step].map(label => ({ value: label, label })), pick: text => send({ text, input: 'typed' }) } : null;

  const seconds = Math.floor(elapsed / 1000);

  return (
    <div className="kiki-workspace">
      <aside className="practice-sidebar">
        <h1>Kiki</h1>
        <p>{user?.target_lang ? user.target_lang + ' practice' : 'Speaking practice'}</p>
        <dl>{[['Language', user?.target_lang], ['Daily life', user?.profession === 'Skipped' ? 'Skipped' : user?.profession], ['Purpose', user?.goal], ['Speaking level', user?.proficiency], ['Daily time', user?.daily_minutes && user.daily_minutes+' min']].map(([label, value]) =>
          <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl>
        <button onClick={() => setVoicePickerOpen(true)}>♪　{status?.localHindiVoices ? voices[voiceFor(user)] : 'Practice voice'}</button>
      </aside>
      <div className="relative flex min-h-0 min-w-0 flex-col overflow-hidden">
      <ChatHeader
        subtitle={pending ? 'Replying…' : topic[step] || 'Speaking practice'}
        onCall={user?.step === 'ready' ? () => onStartCall?.(Boolean(cloudAvailable && cloudMic)) : undefined}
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
                      playMessages(res.messages || []);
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

      <main className="chat-wallpaper flex-1 overflow-y-auto px-3 py-3" aria-label="Chat with Kiki">
        <div className="flex flex-col gap-1.5">
          <div className="chat-tools"><span>{topic[step] || (user?.daily_minutes ? user.daily_minutes+' min practice' : 'Practice')}</span><button onClick={() => setVoicePickerOpen(true)}>♪　Choose voice</button></div>
          {messages.map((m) => (
            <div key={m.id} className="flex flex-col" data-noautoplay={m.role === 'kiki' ? '' : undefined}>
              <MessageBubble
                message={m}
                playing={playingId === m.id}
                playbackLabel={source === 'provider' ? (status?.hindiDemoAudio && user?.pair === 'hi-en' ? 'Kiki audio' : provider) : 'Browser voice'}
                progress={progress}
                onPlay={(msg) => (playingId === msg.id ? player.stop() : playMessages([msg]))}
                liveOfferId={pending || step !== 'ready' ? null : liveOfferId}
                onAnswerOffer={(msg, ans) => send({ action: ans === 'yes' ? 'call_yes' : 'call_not_now', messageId: msg.id })}
                onOpenWords={onOpenWords}
              />
            </div>
          ))}
          {pending && <PendingBubble />}
          <div ref={endRef} />
        </div>
      </main>

      {step === 'ready' && !recording && unheardTail.length > 0 && !audioUnlocked && (
        <div className="pointer-events-none absolute inset-x-0 top-32 z-10 flex justify-center">
          <div className="animate-pulse rounded-full bg-wa-header/90 px-3 py-1.5 text-xs text-white shadow">
            🔊 Tap anywhere to hear Kiki
          </div>
        </div>
      )}

      {chips && !recording && (
        <QuickReplies label={chips.label} options={chips.options} onPick={chips.pick} disabled={pending} />
      )}

      {cloudAvailable && !recording && (
        <button type="button" disabled={pending} className="bg-white px-4 py-2 text-sm text-wa-teal" onClick={() => {
          setCloudMic(!cloudMic);
          store.set('kiki_cloud_mic', !cloudMic);
          setMicError('');
        }}>{cloudMic ? 'Using ElevenLabs transcription · Switch to browser' : 'Use ElevenLabs transcription for voice notes and calls'}</button>
      )}
      {micError && <p role="status" className="bg-wa-notice px-4 py-2 text-sm text-wa-ink">{micError}</p>}
      <footer className="flex items-center gap-2 bg-[#F0F2F5] px-3 pt-2 pb-safe" data-noautoplay="">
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
              <form className="min-w-0 flex-1" onSubmit={e => { e.preventDefault(); if (draft.trim() && !pending) { send({ text: draft.trim(), input: 'typed' }); setDraft(''); } }}>
                <input className="w-full bg-transparent text-sm outline-none" aria-label="Your reply" placeholder="Type a reply or hold the mic" value={draft} onChange={e => setDraft(e.target.value)} maxLength={1000} />
              </form>
            </>
          )}
        </div>
        {draft.trim() && !recording ? <button className="send-reply" disabled={pending} onClick={() => { send({ text: draft.trim(), input: 'typed' }); setDraft(''); }}>Send</button> : <MicButton
          cloudUserId={cloudAvailable && cloudMic ? user?.id : null}
          lang={lang}
          disabled={pending || !user}
          onStart={() => {
            setMicError('');
            player.stop(); // never record while Kiki is talking
            setInterim('');
            setRecording(true);
          }}
          onInterim={setInterim}
          onCancel={() => setRecording(false)}
          onError={setMicError}
          onResult={({ text, confidence, durationMs, releasedAt }) => {
            setRecording(false);
            send({ text, sttConfidence: confidence, sttLang: lang, durationMs: Math.round(durationMs) }, { released: releasedAt });
          }}
        />}
      </footer>

      {voicePickerOpen && status?.localHindiVoices && user ? <PracticeVoices user={user} onUserChange={onUserChange} playingId={playingId} onClose={() => setVoicePickerOpen(false)} /> : <VoicePicker provider={provider} playingId={playingId} sample={sample && user && {
        id: 'provider-preview', text: sample.text, audioUrl: speechUrl(user.id, { message: sample.id, preview: 'provider' }), providerOnly: true,
      }} open={voicePickerOpen} onClose={() => setVoicePickerOpen(false)} />}
      <UsageSheet open={usageOpen} onClose={() => setUsageOpen(false)} />
      <HelplineOverlay helpline={helpline} onClose={() => setHelpline(null)} />
      <Toast message={toast} />
      </div>
    </div>
  );
}
