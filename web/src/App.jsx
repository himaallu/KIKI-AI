import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import ChatScreen from './screens/ChatScreen.jsx';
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
  const [callNotice, setCallNotice] = useState(false);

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
          { id: tempId, role: 'user', text: body.text || '…', kind: 'chat', created_at: new Date().toISOString(), meta: { voice: true, durationMs: body.durationMs } },
        ]);
      }
      setPending(true);
      try {
        const res = await api.turn(user.id, body);
        setUser(res.user);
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
    [user],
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
    <div className="relative mx-auto h-[100dvh] max-w-[420px] overflow-hidden bg-white shadow-xl sm:border-x sm:border-black/10">
      <ChatScreen
        status={status}
        statusError={statusError}
        user={user}
        messages={messages}
        pending={pending}
        onSend={send}
        onReset={reset}
        onStartCall={() => setCallNotice(true)}
      />
      {callNotice && (
        // Placeholder until the call screen is built in Phase 3.
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-wa-header px-8 text-center text-white">
          <div className="flex h-24 w-24 items-center justify-center rounded-full bg-wa-green text-4xl font-bold">K</div>
          <div className="text-xl font-semibold">Calling Kiki…</div>
          <p className="text-sm text-white/80">The live call screen is built in Phase 3.</p>
          <button
            type="button"
            onClick={() => setCallNotice(false)}
            className="mt-4 rounded-full bg-red-500 px-6 py-3 text-sm font-semibold"
          >
            Back to chat
          </button>
        </div>
      )}
    </div>
  );
}
