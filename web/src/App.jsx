import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import ChatScreen from './screens/ChatScreen.jsx';
import CallScreen from './screens/CallScreen.jsx';
import WordsScreen from './screens/WordsScreen.jsx';
import SettingsScreen from './screens/SettingsScreen.jsx';
import RecapCard from './screens/RecapCard.jsx';
import Toast from './components/Toast.jsx';
import * as player from './voice/player.js';

const USER_KEY = 'kiki_user_id';

function savedUserId() {
  try {
    return localStorage.getItem(USER_KEY);
  } catch {
    return null;
  }
}

function saveUserId(id) {
  try {
    localStorage.setItem(USER_KEY, id);
  } catch {
    /* ignore: the user just won't be remembered after reload */
  }
}

export default function App() {
  const [status, setStatus] = useState(null);
  const [statusError, setStatusError] = useState(false);
  const [user, setUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [pending, setPending] = useState(false);
  const [callCloudMic, setCallCloudMic] = useState(false);
  const [inCall, setInCall] = useState(false);
  const [usage, setUsage] = useState(null);
  const [wordsOpen, setWordsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voicePickerRequest, setVoicePickerRequest] = useState(0);
  const [recapSheet, setRecapSheet] = useState(null);
  const [appToast, setAppToast] = useState(null);
  const refreshUsage = useCallback(() => api.usage().then(setUsage).catch(() => {}), []);

  // Load status + the local user; keep retrying until the server is up.
  useEffect(() => {
    let cancelled = false;
    let timer;
    const load = async () => {
      try {
        const [s, u] = await Promise.all([api.status(), api.user(savedUserId())]);
        if (cancelled) return;
        setStatus(s);
        setStatusError(false);
        refreshUsage();
        setUser(u.user);
        setMessages(u.messages);
        saveUserId(u.user.id);
      } catch {
        if (cancelled) return;
        setStatusError(true);
        timer = setTimeout(load, 3000);
      }
    };
    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  const send = useCallback(
    async (body) => {
      if (!user) throw new Error('no user');
      // Show the user's voice note straight away; the server's copy replaces it.
      const tempId = `tmp-${Date.now()}`;
      if (body.text !== undefined) {
        setMessages((m) => [
          ...m,
          { id: tempId, role: 'user', text: body.text || '…', kind: 'chat', created_at: new Date().toISOString(), meta: { voice: body.input !== 'typed', durationMs: body.durationMs } },
        ]);
      }
      setPending(true);
      try {
        const res = await api.turn(user.id, body);
        setUser(res.user);
        if (user.step !== 'ready') refreshUsage(); // onboarding may have asked the AI
        setMessages((m) => {
          const updated = m.filter((x) => x.id !== tempId);
          // An answered offer changes an existing message's buttons.
          if (body.messageId) {
            const answer = body.action === 'call_yes' ? 'yes' : 'not_now';
            return [...updated.map((x) => (x.id === body.messageId ? { ...x, meta: { ...x.meta, answered: answer } } : x)), ...res.messages];
          }
          return [...updated, ...res.messages];
        });
        return res;
      } catch (err) {
        setMessages((m) => m.filter((x) => x.id !== tempId));
        throw err;
      } finally {
        setPending(false);
      }
    },
    [user, refreshUsage],
  );

  const reset = useCallback(async () => {
    if (!user || !window.confirm('Reset the demo? This clears the chat and starts onboarding again.')) return;
    player.stop();
    try {
      localStorage.removeItem(`kiki_heard_${user.id}`);
      localStorage.removeItem('kiki_mic_lang');
    } catch {
      /* ignore */
    }
    const u = await api.reset(user.id);
    setUser(u.user);
    setMessages(u.messages);
    window.location.reload(); // simplest way to reset every bit of UI state
  }, [user]);

  return (
    <div className="relative mx-auto h-[100dvh] max-w-[960px] overflow-hidden bg-white shadow-xl sm:border-x sm:border-black/10">
      <ChatScreen
        status={status}
        statusError={statusError}
        usage={usage}
        user={user}
        messages={messages}
        pending={pending}
        onSend={send}
        onUserChange={setUser}
        onReset={reset}
        onStartCall={(useCloudMic) => {
          setCallCloudMic(useCloudMic);
          player.stop();
          setRecapSheet(null);
          setInCall(true);
        }}
        onOpenWords={() => setWordsOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        voicePickerRequest={voicePickerRequest}
        onNextDay={async () => {
          const res = await api.nextDay(user.id);
          setMessages((m) => {
            // The new offer replaces any older open one.
            const updated = m.map((x) => (x.meta?.offer === 'call' && !x.meta.answered ? { ...x, meta: { ...x.meta, answered: 'superseded' } } : x));
            return [...updated, ...res.messages];
          });
          refreshUsage();
          return res;
        }}
      />
      {inCall && user && (
        <CallScreen
          localVoice={status?.localHindiVoices && (user.voice ? user.voice !== 'provider' : user.mother_tongue === 'Hindi')}
          cloudMic={callCloudMic}
          cloudVoice={status?.localHindiVoices || ['elevenlabs', 'sarvam'].includes(status?.tts)}
          user={user}
          onEnded={(res) => {
            if (res.user) setUser(res.user);
            if (res.messages?.length) setMessages((m) => [...m, ...res.messages]);
            setInCall(false);
            refreshUsage();
            if (res.recap && res.reason !== 'noise') setRecapSheet(res.recap);
            if (res.reason === 'noise') {
              // Kiki said "voice note bhej do": point at the mic in the chat.
              setAppToast('Too noisy for a call? Hold the mic and send Kiki a voice note.');
              setTimeout(() => setAppToast(null), 6000);
            }
          }}
        />
      )}
      {recapSheet && !inCall && (
        <div className="absolute inset-0 z-30 flex flex-col justify-end bg-black/40" onClick={() => setRecapSheet(null)} data-noautoplay="">
          <div className="rounded-t-2xl bg-white px-4 pb-5 pt-4 shadow-xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Call recap">
            <RecapCard
              recap={recapSheet}
              onOpenWords={() => {
                setRecapSheet(null);
                setWordsOpen(true);
              }}
            />
            <button type="button" onClick={() => setRecapSheet(null)} className="mt-4 w-full rounded-full bg-wa-teal py-2.5 text-sm font-semibold text-white">
              Back to chat
            </button>
          </div>
        </div>
      )}
      {wordsOpen && user && <WordsScreen user={user} onClose={() => setWordsOpen(false)} />}
      {settingsOpen && user && (
        <SettingsScreen
          user={user}
          onClose={() => setSettingsOpen(false)}
          onUserChange={setUser}
          onOpenVoice={() => {
            setSettingsOpen(false);
            setVoicePickerRequest((n) => n + 1);
          }}
          onReset={reset}
        />
      )}
      {!inCall && <Toast message={appToast} />}
    </div>
  );
}
