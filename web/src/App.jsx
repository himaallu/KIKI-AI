import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';
import ChatScreen from './screens/ChatScreen.jsx';
import CallScreen from './screens/CallScreen.jsx';
import WordsScreen from './screens/WordsScreen.jsx';
import SettingsScreen from './screens/SettingsScreen.jsx';
import RecapCard from './screens/RecapCard.jsx';
import Toast from './components/Toast.jsx';
import IncomingCall from './screens/IncomingCall.jsx';
import MemoryScreen from './screens/MemoryScreen.jsx';
import ContactChat from './screens/ContactChat.jsx';
import { contactById } from './layout/contacts.js';
import Sidebar, { NavRail } from './layout/Sidebar.jsx';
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

function useIsDesktop() {
  const query = '(min-width: 768px)';
  const [match, setMatch] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return undefined;
    const on = () => setMatch(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return match;
}

// A call (or the incoming-call screen) fills a phone; on desktop it floats as a phone-sized card.
function PhoneFrame({ children, z = 'z-40' }) {
  return (
    <div className={`absolute inset-0 ${z} md:flex md:items-center md:justify-center md:bg-[#0B141A]/60 md:backdrop-blur-[2px]`}>
      <div className="relative h-full w-full overflow-hidden md:h-[min(780px,94%)] md:w-[400px] md:rounded-[28px] md:shadow-2xl">{children}</div>
    </div>
  );
}

const seenKey = (id) => `kiki_seen_${id}`;

export default function App() {
  const isDesktop = useIsDesktop();
  const [tab, setTab] = useState('chats'); // left side: chats | calls | memory | words
  const [pane, setPane] = useState('chat'); // right side: chat | memory | words | settings | contact
  const [contactId, setContactId] = useState(null);
  const [mobileView, setMobileView] = useState('pane'); // phones show the list or the open pane
  const [map, setMap] = useState(null);
  const [mapError, setMapError] = useState(false);
  const [seenId, setSeenId] = useState(0);
  const [status, setStatus] = useState(null);
  const [statusError, setStatusError] = useState(false);
  const [user, setUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [pending, setPending] = useState(false);
  const [inCall, setInCall] = useState(false);
  const [usage, setUsage] = useState(null);
  const [voicePickerRequest, setVoicePickerRequest] = useState(0);
  const [recapSheet, setRecapSheet] = useState(null);
  const [appToast, setAppToast] = useState(null);
  const [incoming, setIncoming] = useState(null); // { offerId, preview } while Kiki is ringing
  const flash = useCallback((msg, ms = 4000) => {
    setAppToast(msg);
    setTimeout(() => setAppToast(null), ms);
  }, []);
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
        player.setNaturalVoiceAvailable(s.tts && s.tts !== 'browser');
        refreshUsage();
        setUser(u.user);
        setMessages(u.messages);
        saveUserId(u.user.id);
        // Returning users land on the chat list like WhatsApp; first-timers go straight into the chat.
        setMobileView(u.user.step === 'ready' ? 'list' : 'pane');
        try {
          setSeenId(Number(localStorage.getItem(seenKey(u.user.id))) || 0);
        } catch {
          /* ignore */
        }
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
          { id: tempId, role: 'user', text: body.text || '…', kind: 'chat', created_at: new Date().toISOString(), meta: body.typed ? { voice: false, typed: true } : { voice: true, durationMs: body.durationMs } },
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

  // Kiki reaches out first ("Simulate next day", or the daily call time arriving): her message
  // goes in the chat and the screen rings.
  const kikiReachesOut = useCallback(
    async (scheduled) => {
      const res = await api.nextDay(user.id, scheduled);
      setMessages((m) => {
        // The new offer replaces any older open one.
        const updated = m.map((x) => (x.meta?.offer === 'call' && !x.meta.answered ? { ...x, meta: { ...x.meta, answered: 'superseded' } } : x));
        return [...updated, ...res.messages];
      });
      refreshUsage();
      const offer = res.messages.find((x) => x.meta?.offer === 'call');
      if (offer) {
        player.stop();
        setIncoming({ offerId: offer.id, preview: offer.text });
      }
      return { ...res, ringing: Boolean(offer) };
    },
    [user, refreshUsage],
  );

  // The daily call time (Settings / first-time flow): ring once a day while the app is open.
  useEffect(() => {
    if (!user?.call_time || user.step !== 'ready') return undefined;
    const check = () => {
      if (inCall || incoming || document.hidden) return;
      const now = new Date();
      const today = now.toDateString();
      const [h, m] = user.call_time.split(':').map(Number);
      const minutesLate = now.getHours() * 60 + now.getMinutes() - (h * 60 + m);
      let last = null;
      try {
        last = localStorage.getItem(`kiki_last_ring_${user.id}`);
      } catch {
        /* ignore */
      }
      if (minutesLate >= 0 && minutesLate <= 2 && last !== today) {
        try {
          localStorage.setItem(`kiki_last_ring_${user.id}`, today);
        } catch {
          /* ignore */
        }
        kikiReachesOut(true).catch(() => {});
      }
    };
    check();
    const t = setInterval(check, 20000);
    return () => clearInterval(t);
  }, [user, inCall, incoming, kikiReachesOut]);

  const answerIncoming = useCallback(
    async (accept) => {
      const call = incoming;
      setIncoming(null);
      if (!call) return;
      try {
        const res = await send({ action: accept ? 'call_yes' : 'call_not_now', messageId: call.offerId });
        if (res.action === 'start_call') {
          player.stop();
          setRecapSheet(null);
          setInCall(true);
        } else {
          const notes = (res.messages || []).filter((x) => x.role === 'kiki' && x.meta?.voice);
          if (notes.length) player.play(notes.map((x) => ({ id: x.id, text: x.text })));
        }
      } catch {
        flash('Couldn’t reach Kiki. Check the server and try again.');
      }
    },
    [incoming, send, flash],
  );

  // ---- Layout: which list / pane is showing ----
  const chatVisible = pane === 'chat' && (isDesktop || mobileView === 'pane');
  const lastId = useMemo(() => messages.reduce((max, m) => (typeof m.id === 'number' && m.id > max ? m.id : max), 0), [messages]);
  useEffect(() => {
    if (!chatVisible || !user || lastId <= seenId) return;
    setSeenId(lastId);
    try {
      localStorage.setItem(seenKey(user.id), String(lastId));
    } catch {
      /* ignore */
    }
  }, [chatVisible, lastId, seenId, user]);
  const unread = chatVisible ? 0 : messages.filter((m) => m.role === 'kiki' && typeof m.id === 'number' && m.id > seenId && !m.meta?.daySeparator).length;

  const openTab = useCallback(
    (t) => {
      setTab(t);
      if (isDesktop) setPane(t === 'memory' ? 'memory' : t === 'words' ? 'words' : 'chat');
      else setMobileView('list');
    },
    [isDesktop],
  );
  const openChat = useCallback(() => {
    setPane('chat');
    setMobileView('pane');
    if (tab !== 'chats' && tab !== 'calls') setTab('chats');
  }, [tab]);
  const openSettings = useCallback(() => {
    setPane('settings');
    setMobileView('pane');
  }, []);
  const closePane = useCallback(() => {
    setPane('chat');
    if (!isDesktop) setMobileView('list');
    if (tab === 'memory' || tab === 'words') setTab('chats');
  }, [isDesktop, tab]);

  // Kiki's memory map (also feeds the Calls list): refreshed whenever there's something new.
  const needMap = tab !== 'chats' || pane === 'memory';
  useEffect(() => {
    if (!user || !needMap || inCall) return;
    let cancelled = false;
    api
      .map(user.id)
      .then((m) => !cancelled && (setMap(m), setMapError(false)))
      .catch(() => !cancelled && setMapError(true));
    return () => {
      cancelled = true;
    };
  }, [user, needMap, inCall, messages.length]);

  const startCall = useCallback(() => {
    if (user?.step !== 'ready') return;
    player.stop();
    setRecapSheet(null);
    setInCall(true);
  }, [user]);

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

  const memory = <MemoryScreen data={map} error={mapError} user={user} embedded={!isDesktop} onBack={closePane} />;
  const showList = isDesktop || mobileView === 'list';
  const showPane = isDesktop || mobileView === 'pane';

  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden bg-white">
      <NavRail tab={tab} onTab={openTab} unread={unread} onOpenSettings={openSettings} settingsOpen={pane === 'settings'} user={user} />
      {showList && (
        <div className="h-full w-full md:w-auto">
          <Sidebar
            tab={tab}
            onTab={openTab}
            isDesktop={isDesktop}
            user={user}
            messages={messages}
            unread={unread}
            onOpenChat={openChat}
            chatOpen={isDesktop && pane === 'chat'}
            onStartCall={startCall}
            map={map}
            onOpenSettings={openSettings}
            onReset={reset}
            openContact={isDesktop && pane === 'contact' ? contactId : null}
            onOpenContact={(id) => {
              setContactId(id);
              setPane('contact');
              setMobileView('pane');
            }}
            mobileMemory={memory}
            mobileWords={user && <WordsScreen user={user} embedded refreshKey={messages.length} onClose={closePane} />}
          />
        </div>
      )}

      <section className={`relative min-w-0 flex-1 ${showPane ? 'flex' : 'hidden'} flex-col`} aria-label="Conversation">
        <div className={pane === 'chat' ? 'h-full' : 'hidden'}>
          <ChatScreen
            status={status}
            statusError={statusError}
            usage={usage}
            user={user}
            messages={messages}
            pending={pending}
            onSend={send}
            onReset={reset}
            onStartCall={startCall}
            onBack={user?.step === 'ready' || mobileView === 'pane' ? () => setMobileView('list') : undefined}
            onOpenWords={() => openTab('words')}
            onOpenSettings={openSettings}
            voicePickerRequest={voicePickerRequest}
            onNextDay={() => kikiReachesOut(false)}
          />
        </div>
        {isDesktop && pane === 'memory' && memory}
        {pane === 'contact' && contactById(contactId) && (
          <ContactChat contact={contactById(contactId)} onBack={() => setMobileView('list')} onOpenKiki={openChat} />
        )}
        {isDesktop && pane === 'words' && user && <WordsScreen user={user} refreshKey={messages.length} onClose={closePane} />}
        {pane === 'settings' && user && (
          <SettingsScreen
            user={user}
            onClose={closePane}
            onUserChange={setUser}
            onOpenVoice={() => {
              setPane('chat');
              setMobileView('pane');
              setVoicePickerRequest((n) => n + 1);
            }}
            onReset={reset}
          />
        )}
      </section>

      {inCall && user && (
        <PhoneFrame>
          <CallScreen
            user={user}
            onEnded={(res) => {
              if (res.user) setUser(res.user);
              if (res.messages?.length) setMessages((m) => [...m, ...res.messages]);
              setInCall(false);
              refreshUsage();
              if (res.recap && res.reason !== 'noise') setRecapSheet(res.recap);
              if (res.reason === 'noise') {
                // Kiki said "voice note bhej do": point at the mic in the chat.
                openChat();
                setAppToast('Too noisy for a call? Hold the mic and send Kiki a voice note.');
                setTimeout(() => setAppToast(null), 6000);
              }
            }}
          />
        </PhoneFrame>
      )}
      {recapSheet && !inCall && (
        <div
          className="absolute inset-0 z-30 flex flex-col justify-end bg-black/40 md:items-center md:justify-center"
          onClick={() => setRecapSheet(null)}
          data-noautoplay=""
        >
          <div
            className="rounded-t-2xl bg-white px-4 pb-5 pt-4 shadow-xl md:w-[440px] md:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Call recap"
          >
            <RecapCard
              recap={recapSheet}
              onOpenWords={() => {
                setRecapSheet(null);
                openTab('words');
              }}
            />
            <button
              type="button"
              onClick={() => {
                setRecapSheet(null);
                openChat();
              }}
              className="mt-4 w-full rounded-full bg-wa-accent py-2.5 text-sm font-semibold text-white"
            >
              Back to chat
            </button>
          </div>
        </div>
      )}
      {incoming && !inCall && (
        <PhoneFrame z="z-50">
          <IncomingCall
            preview={incoming.preview}
            onAccept={() => answerIncoming(true)}
            onDecline={() => answerIncoming(false)}
            onMissed={() => {
              setIncoming(null);
              flash('Missed call from Kiki. You can still say yes in the chat.');
            }}
          />
        </PhoneFrame>
      )}
      {!inCall && <Toast message={appToast} />}
    </div>
  );
}
