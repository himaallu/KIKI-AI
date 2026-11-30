// Live voice call with Kiki.
// Turn-taking: Kiki speaks first → mic opens → SILENCE_END_MS of silence ends your turn →
// Kiki thinks → Kiki replies → mic reopens. The mic is never open while Kiki speaks.
import { useCallback, useEffect, useRef, useState } from 'react';
import { liveTranscript } from '../voice/realtimeStt.js';
import { transcribeClip } from '../voice/cloudStt.js';
import { speechUrl, playableNote } from '../voice/speechUrl.js';
import { api } from '../api.js';
import Avatar from '../components/Avatar.jsx';
import LanguageDial from '../components/LanguageDial.jsx';
import * as player from '../voice/player.js';
import { browserSttSupported } from '../voice/browserStt.js';
import { isAndroid, openMic } from '../voice/recorder.js';
import { listenForTurn } from '../voice/turn.js';

const LANG_LABEL = { 'hi-IN': 'हिंदी', 'en-IN': 'English', 'ta-IN': 'தமிழ்', 'kn-IN': 'ಕನ್ನಡ' };
const SILENCE_PROMPT_MS = 6000; // plan: no speech for 6 s → "take your time"; 12 s → easier question

// Browser recognition can only listen for one language at a time. When English is part of
// the pair, Indian-English recognition copes best with mixed speech; otherwise use the
// language being practised.
function listenLangs(user) {
  const first = user.motherCode === 'en-IN' || user.targetCode === 'en-IN' ? 'en-IN' : user.targetCode;
  return [...new Set([first, user.targetCode, user.motherCode].filter(Boolean))];
}

function clock(sec) {
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

// Underline the natural versions Kiki recast, softly.
function Highlighted({ text, recasts }) {
  const phrases = (recasts || []).map((r) => r.natural_version).filter((p) => p && p.length > 1);
  if (!phrases.length) return text;
  const lower = text.toLowerCase();
  const parts = [];
  let i = 0;
  while (i < text.length) {
    let hit = null;
    for (const p of phrases) {
      const at = lower.indexOf(p.toLowerCase(), i);
      if (at !== -1 && (!hit || at < hit.at)) hit = { at, len: p.length };
    }
    if (!hit) {
      parts.push(text.slice(i));
      break;
    }
    if (hit.at > i) parts.push(text.slice(i, hit.at));
    parts.push(
      <span key={hit.at} className="underline decoration-wa-green decoration-2 underline-offset-4">
        {text.slice(hit.at, hit.at + hit.len)}
      </span>,
    );
    i = hit.at + hit.len;
  }
  return parts;
}

const Icon = {
  mic: (
    <path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z" />
  ),
  micOff: (
    <path d="M19 11h-2a5 5 0 0 1-.4 1.97l1.5 1.5A6.96 6.96 0 0 0 19 11ZM15 11V5a3 3 0 0 0-5.94-.6L15 10.34V11ZM4.27 3 3 4.27l6 6V11a3 3 0 0 0 4.5 2.6l1.65 1.65A5 5 0 0 1 7 11H5a7 7 0 0 0 6 6.92V21h2v-3.08a6.9 6.9 0 0 0 3.6-1.47L19.73 21 21 19.73 4.27 3Z" />
  ),
  cc: (
    <path d="M19 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Zm-8 7H9.5v-.5h-2v3h2V13H11v1a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1Zm7 0h-1.5v-.5h-2v3h2V13H18v1a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1Z" />
  ),
  end: (
    <path d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85a1 1 0 0 1-1.41-.01L.29 13.08a1 1 0 0 1 0-1.41C3.34 8.77 7.46 7 12 7s8.66 1.77 11.71 4.67a1 1 0 0 1 0 1.41l-2.48 2.48a1 1 0 0 1-1.41.01 11.3 11.3 0 0 0-2.67-1.85 1 1 0 0 1-.56-.9v-3.1A15 15 0 0 0 12 9Z" />
  ),
};

function RoundButton({ label, onClick, active, danger, children, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active}
      className={
        'flex h-14 w-14 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-40 ' +
        (danger ? 'bg-[#F15C6D] text-white' : active ? 'bg-white text-wa-header' : 'bg-white/15 text-white')
      }
    >
      <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}

export default function CallScreen({ user, onEnded, cloudVoice, localVoice, cloudMic }) {
  const [phase, setPhase] = useState('connecting'); // connecting | kiki | listening | thinking | muted | ending | error
  const [captions, setCaptions] = useState([]);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [muted, setMuted] = useState(false);
  const [level, setLevel] = useState(0);
  const [interim, setInterim] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [dial, setDial] = useState(user.dial ?? 20);
  const [error, setError] = useState(null);
  const [suggestion, setSuggestion] = useState(null);
  const [demoMode, setDemoMode] = useState(false);
  const [unlockToast, setUnlockToast] = useState(null);
  const toastTimer = useRef(null);
  const showUnlocked = (list) => {
    if (!list?.length) return;
    setUnlockToast(list.length === 1 ? `New word unlocked: ${list[0]}` : `New words unlocked: ${list.join(', ')}`);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setUnlockToast(null), 3500);
  };
  const langs = listenLangs(user);
  const [helpline, setHelpline] = useState(null);
  const [lang, setLang] = useState(langs[0]);

  const runToken = useRef(null); // only the current run of the call loop may act
  const callRef = useRef(null); // { callId, maxCallSeconds, silenceEndMs, startedAtMs }
  const micRef = useRef(null);
  const listenerRef = useRef(null);
  const mutedRef = useRef(false);
  const langRef = useRef(lang);
  const unmuteRef = useRef(null);
  const timeUpRef = useRef(false);
  const endingRef = useRef(false);
  const captionsEnd = useRef(null);

  const addCaption = (c) => setCaptions((list) => [...list.slice(-30), c]);

  const endCall = useCallback(
    async (reason = 'user') => {
      if (endingRef.current) return;
      endingRef.current = true;
      runToken.current = null;
      setPhase('ending');
      listenerRef.current?.abort();
      player.stop();
      micRef.current?.close();
      micRef.current = null;
      unmuteRef.current?.();
      let result = { messages: [], durationSec: elapsed };
      if (callRef.current) {
        try {
          result = await api.callEnd(user.id, callRef.current.callId);
        } catch {
          /* the server will close it on the next call */
        }
      }
      onEnded?.({ ...result, reason });
    },
    [user.id, onEnded, elapsed],
  );
  const endRef = useRef(endCall);
  endRef.current = endCall;

  const kikiSays = async (msg, prompt) => {
    setPhase('kiki');
    const id = `call-${msg.id}`;
    if (prompt) await player.speak({id,text:msg.text,audioUrl:cloudVoice && speechUrl(user.id,{prompt})});
    else await player.speak(playableNote(user.id,msg,cloudVoice,localVoice,msg.timing,id));
  };

  // ---- The call loop ----
  useEffect(() => {
    const token = {};
    runToken.current = token;
    const live = () => runToken.current === token && !endingRef.current;
    const run = async () => {
      if (!cloudMic && !browserSttSupported) {
        setError('Live calls need Google Chrome for now (the browser’s speech recognition).');
        setPhase('error');
        return;
      }
      // Open the mic for the level meter + silence detection (not on Android: there the
      // browser's recognition needs the mic to itself).
      let mic = null;
      if ((cloudMic || !isAndroid) && navigator.mediaDevices?.getUserMedia) {
        try {
          mic = await openMic();
        } catch (e) {
          if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') {
            if (!live()) return;
            setError('Microphone blocked. Allow mic access for this site (icon left of the address bar), then call again.');
            setPhase('error');
            return;
          }
          mic = null; // carry on with recognition only
        }
      }
      if (!live()) return mic?.close();
      if (cloudMic && !mic) {
        setError('Could not open the microphone for ElevenLabs transcription.');
        setPhase('error');
        return;
      }
      micRef.current = mic;

      let start;
      try {
        start = await api.callStart(user.id);
      } catch {
        setError('Couldn’t connect the call. Check that the server is running.');
        setPhase('error');
        return;
      }
      if (!live()) return;
      callRef.current = { ...start, startedAtMs: Date.now() };
      let lines = start.prompts;
      setDial(start.dial);
      setDemoMode(Boolean(start.demoMode));
      setSuggestion(start.suggestion || null);
      addCaption({ id: start.kiki.id, role: 'kiki', text: start.kiki.text, recasts: [] });
      await kikiSays(start.kiki);

      let silenceStage = 0; // 0 → "take your time" at 6 s; 1 → easier question at 12 s; 2 → just wait
      let pendingPrompts = []; // silence prompts Kiki said, saved with the next real turn
      while (live()) {
        if (timeUpRef.current) {
          await kikiSays({ id: 'timeup', text: lines.timeUp }, 'timeUp');
          return endRef.current('time');
        }
        if (mutedRef.current) {
          setPhase('muted');
          await new Promise((r) => (unmuteRef.current = r));
          continue;
        }

        // Small gap so the tail of Kiki's voice isn't picked up as the user speaking.
        await new Promise((r) => setTimeout(r, 300));
        if (!live()) return;
        setPhase('listening');
        setInterim('');
        const listener = listenForTurn({
          lang: langRef.current,
          mic: micRef.current,
          useStt: !cloudMic,
          record: cloudMic,
          silenceEndMs: start.silenceEndMs,
          onLevel: setLevel,
          onInterim: setInterim,
        });
        const liveStt = cloudMic && micRef.current?.stream ? liveTranscript(micRef.current.stream, user.id, setInterim) : null;
        listenerRef.current = listener;
        // Silence handling: no sound at all for 6 s → a gentle prompt.
        const silenceTimer =
          silenceStage < 2 ? setTimeout(() => !listener.heard() && listener.abort('silence'), SILENCE_PROMPT_MS) : null;
        const turn = await listener.done;
        const transcript = turn.heardSpeech && !turn.aborted && live() ? liveStt?.finish() : liveStt?.abort();
        clearTimeout(silenceTimer);
        listenerRef.current = null;
        setLevel(0);
        if (!live()) return;
        if (turn.error === 'not-allowed' || turn.error === 'service-not-allowed') {
          setError('Microphone blocked. Allow mic access for this site, then call again.');
          setPhase('error');
          return;
        }
        if (turn.abortReason === 'silence') {
          const line = silenceStage === 0 ? lines.takeYourTime : lines.easyQuestion;
          silenceStage += 1;
          pendingPrompts.push(line);
          addCaption({ id: `s-${Date.now()}`, role: 'kiki', text: line, recasts: [] });
          await kikiSays({ id: `silence-${silenceStage}`, text: line }, silenceStage === 1 ? 'takeYourTime' : 'easyQuestion');
          continue;
        }
        if (turn.error) {
          setError('Browser recognition stopped. End this call and choose ElevenLabs transcription in the chat.');
          setPhase('error');
          return;
        }
        if (cloudMic && !turn.aborted && turn.heardSpeech) {
          setPhase('thinking');
          try {
            if (!turn.audioBlob?.size) throw new Error();
            const text = await transcript;
            const result = text ? {text} : await transcribeClip(user.id, turn.audioBlob);
            if (!live()) return;
            if (result.error) throw new Error();
            turn.text = result.text;
            turn.noise = !turn.text;
          } catch {
            if (!live()) return;
            setError('Call transcription failed. End the call and check the ElevenLabs connection.');
            setPhase('error');
            return;
          }
        }
        if (turn.aborted) continue; // muted or language switched: listen again
        if (!turn.text && !turn.noise) continue; // nothing heard at all

        if (turn.text) addCaption({ id: `u-${Date.now()}`, role: 'user', text: turn.text });
        setInterim('');
        setPhase('thinking');
        let res;
        try {
          turn.timing.transcribed = performance.now();
          res = await api.callTurn(user.id, start.callId, {
            text: turn.text,
            sttConfidence: turn.confidence,
            noise: turn.noise || undefined,
            prompted: pendingPrompts.length ? pendingPrompts.join(' ') : undefined,
          });
          turn.timing.reply = performance.now();
          pendingPrompts = [];
          silenceStage = 0;
        } catch (e) {
          if (e.status === 409) return endRef.current('closed');
          addCaption({ id: `e-${Date.now()}`, role: 'system', text: 'Connection problem — say that again?' });
          continue;
        }
        if (!live()) return;
        if (res.prompts) lines = res.prompts;
        if (typeof res.dial === 'number') setDial(res.dial);
        if (res.struggling) {
          addCaption({ id: `d-${Date.now()}`, role: 'system', text: `Kiki will use a bit more ${user.mother_tongue} for the rest of this call.` });
        }
        showUnlocked(res.unlocked);
        setSuggestion(res.suggestion || null);
        addCaption({ id: res.kikiMessageId, role: 'kiki', text: res.text, recasts: res.recasts });
        if (res.llmError === 'quota') addCaption({ id: `q-${Date.now()}`, role: 'system', text: 'The AI’s daily quota is used up, so Kiki is ending the call.' });
        else if (res.llmError === 'error') addCaption({ id: `q-${Date.now()}`, role: 'system', text: 'The AI didn’t answer in time; Kiki asked you to repeat.' });
        await kikiSays({ id: res.kikiMessageId, text: res.text, timing: turn.timing, speechParts:res.speechParts });
        if (!live()) return;

        if (res.action === 'show_helpline') {
          // Crisis: pause the call. No more listening; the helpline stays on screen.
          setHelpline(res.helpline || { name: 'Tele-MANAS', number: '14416' });
          setPhase('paused');
          return;
        }
        if (res.action === 'switch_to_voice_note') return endRef.current('noise');
        if (res.action === 'end_call') return endRef.current('script');
      }
    };
    run();

    // Closing the tab mid-call still ends it on the server.
    const onHide = () => callRef.current && !endingRef.current && api.callEndBeacon(user.id, callRef.current.callId);
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      if (runToken.current === token) runToken.current = null;
      listenerRef.current?.abort();
      player.stop();
      micRef.current?.close();
      unmuteRef.current?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Timer + auto end at MAX_CALL_SECONDS ----
  useEffect(() => {
    const t = setInterval(() => {
      const c = callRef.current;
      if (!c) return;
      const sec = Math.floor((Date.now() - c.startedAtMs) / 1000);
      setElapsed(sec);
      if (sec >= c.maxCallSeconds && !timeUpRef.current) {
        timeUpRef.current = true;
        listenerRef.current?.abort(); // if listening, wrap up now; if Kiki is talking, after her line
      }
    }, 500);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    captionsEnd.current?.scrollIntoView({ block: 'end' });
  }, [captions, interim, captionsOn]);

  const toggleMute = () => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    if (next) listenerRef.current?.abort();
    else unmuteRef.current?.();
  };

  const switchLang = () => {
    const next = langs[(langs.indexOf(langRef.current) + 1) % langs.length];
    langRef.current = next;
    setLang(next);
    listenerRef.current?.abort(); // restart listening in the new language
  };

  const status =
    {
      connecting: 'Calling…',
      kiki: 'Kiki is speaking…',
      listening: 'Listening…',
      thinking: 'Thinking…',
      muted: 'Muted — tap the mic to talk',
      ending: 'Call ended',
      paused: 'Call paused',
      error: 'Call failed',
    }[phase] || '';

  const ring = phase === 'listening' ? 1 + level * 0.35 : 1;

  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-gradient-to-b from-[#0B3D36] via-[#075E54] to-[#06443D] text-white">
      {unlockToast && (
        <div className="pointer-events-none absolute inset-x-0 top-4 z-10 flex justify-center px-4" role="status" aria-live="assertive">
          <div className="animate-bounce rounded-full bg-white px-4 py-2 text-sm font-semibold text-wa-header shadow-lg">🎉 {unlockToast}</div>
        </div>
      )}

      {/* Top: who + timer + dial */}
      <div className="flex flex-col items-center gap-1 px-6 pt-8" style={{ paddingTop: 'max(2rem, env(safe-area-inset-top))' }}>
        <div className="flex items-center gap-1.5 text-xs text-white/70">
          <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true">
            <path d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5Zm-3 8V7a3 3 0 1 1 6 0v3H9Z" />
          </svg>
          Practice call · no judging
        </div>
        <div className="mt-4 text-2xl font-semibold">Kiki</div>
        <div className="text-sm tabular-nums text-white/80" aria-live="off">
          {phase === 'connecting' ? 'Calling…' : clock(elapsed)}
        </div>
        <div className="mt-4 w-full max-w-[300px]">
          <LanguageDial dial={dial} target={user.target_lang} mother={user.mother_tongue} />
        </div>
      </div>

      {/* Middle: avatar with speaking/listening ring */}
      <div className={`flex flex-1 flex-col items-center justify-center gap-4 px-6 ${captionsOn ? 'scale-[0.8]' : ''} transition-transform`}>
        <div className="relative flex items-center justify-center">
          {phase === 'kiki' && <span className="absolute h-36 w-36 animate-ping rounded-full bg-wa-green/25" />}
          <span
            className="absolute h-32 w-32 rounded-full border-4 border-wa-green/60 transition-transform duration-100"
            style={{ transform: `scale(${ring})`, opacity: phase === 'listening' ? 1 : 0 }}
          />
          <Avatar size={112} />
        </div>
        <div className="text-center" role="status" aria-live="polite">
          <div className="text-base font-medium">{status}</div>
          {error && <p className="mt-2 max-w-[300px] text-sm text-white/85">{error}</p>}
        </div>
      </div>

      {/* Captions */}
      {captionsOn && phase !== 'error' && (
        <div className="mx-4 mb-3 max-h-[30%] min-h-[96px] overflow-y-auto rounded-2xl bg-black/25 px-4 py-3 text-[15px] leading-snug" aria-label="Live captions">
          {captions.length === 0 && !interim && <p className="text-sm text-white/60">Captions will appear here.</p>}
          {captions.map((c) => (
            <p key={c.id} className={'mb-2 ' + (c.role === 'user' ? 'text-right text-[#C8F7D8]' : c.role === 'system' ? 'text-center text-xs text-white/60' : 'text-white')}>
              {c.role === 'kiki' && <span className="mr-1.5 text-xs font-semibold text-wa-green">Kiki</span>}
              {c.role === 'kiki' ? <Highlighted text={c.text} recasts={c.recasts} /> : c.text}
            </p>
          ))}
          {phase === 'listening' && interim && <p className="mb-2 text-right italic text-[#C8F7D8]/70">{interim}</p>}
          <div ref={captionsEnd} />
        </div>
      )}

      {helpline && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-5 bg-[#0B3D36]/95 px-8 text-center" role="alertdialog" aria-label="Helpline">
          <div className="text-lg font-semibold leading-snug">You don’t have to go through this alone.</div>
          <div className="rounded-2xl bg-white px-6 py-5 text-wa-ink shadow-xl">
            <div className="text-sm text-wa-muted">{helpline.name}</div>
            <div className="text-4xl font-bold tracking-wide">{helpline.number}</div>
            <div className="mt-1 text-sm">free, 24/7</div>
          </div>
          <a href={`tel:${helpline.number}`} className="w-full max-w-[260px] rounded-full bg-wa-green py-3 text-base font-semibold text-wa-header shadow">
            📞 Call {helpline.number}
          </a>
          <p className="text-xs text-white/70">Kiki has paused this call.</p>
          <button type="button" onClick={() => endCall('helpline')} className="rounded-full bg-white/15 px-5 py-2 text-sm">
            End call
          </button>
        </div>
      )}

      {/* Demo mode: Kiki follows a script, so show what to say next */}
      {demoMode && suggestion && phase === 'listening' && (
        <div className="mx-4 mb-3 rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm">
          <div className="text-[11px] uppercase tracking-wide text-white/60">Demo script · try saying</div>
          <div className="mt-0.5 font-medium">“{suggestion}”</div>
        </div>
      )}

      {/* Controls */}
      <div className="flex flex-col items-center gap-3 px-6 pb-8" style={{ paddingBottom: 'max(2rem, env(safe-area-inset-bottom))' }}>
        {phase === 'listening' && (cloudMic || interim) && (
          <button
            type="button"
            onClick={() => listenerRef.current?.finishNow()}
            className="rounded-full bg-wa-green px-5 py-2 text-sm font-semibold text-wa-header shadow active:scale-95"
          >
            Done talking ✓
          </button>
        )}
        {!cloudMic && <button
          type="button"
          onClick={switchLang}
          disabled={langs.length < 2 || phase === 'error' || phase === 'ending'}
          className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/85"
          aria-label={`Kiki listens for ${LANG_LABEL[lang] || lang}. Tap to change.`}
        >
          Listening for: <span className="font-semibold">{LANG_LABEL[lang] || lang}</span>
          {langs.length > 1 && ' ⇄'}
        </button>}
        <div className="flex items-center justify-center gap-6 rounded-[32px] bg-black/20 px-6 py-3">
          <RoundButton label={captionsOn ? 'Hide captions' : 'Show captions'} onClick={() => setCaptionsOn((v) => !v)} active={captionsOn}>
            {Icon.cc}
          </RoundButton>
          <RoundButton label={muted ? 'Unmute' : 'Mute'} onClick={toggleMute} active={muted} disabled={phase === 'error' || phase === 'ending'}>
            {muted ? Icon.micOff : Icon.mic}
          </RoundButton>
          <RoundButton label="End call" onClick={() => endCall('user')} danger disabled={phase === 'ending'}>
            {Icon.end}
          </RoundButton>
        </div>
      </div>
    </div>
  );
}
