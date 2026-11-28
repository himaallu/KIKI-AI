import { useEffect, useState } from 'react';
import { api } from './api.js';
import ChatScreen from './screens/ChatScreen.jsx';

export default function App() {
  const [status, setStatus] = useState(null);
  const [statusError, setStatusError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer;
    const load = async () => {
      try {
        const s = await api.status();
        if (cancelled) return;
        setStatus(s);
        setStatusError(false);
      } catch {
        if (cancelled) return;
        setStatusError(true);
        timer = setTimeout(load, 3000); // keep retrying until the server is up
      }
    };
    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  return (
    <div className="mx-auto h-[100dvh] max-w-[420px] overflow-hidden bg-white shadow-xl sm:border-x sm:border-black/10">
      <ChatScreen status={status} statusError={statusError} />
    </div>
  );
}
