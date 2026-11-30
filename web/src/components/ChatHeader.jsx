import { useEffect, useRef, useState } from 'react';
import Avatar from './Avatar.jsx';
import { BackIcon, CallsIcon, DotsIcon } from './Icons.jsx';

export default function ChatHeader({ subtitle = 'online', menu = [], onCall, onBack }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  return (
    <header className="relative z-20 flex h-[60px] shrink-0 items-center gap-3 border-b border-wa-line bg-wa-panel px-3 text-wa-ink md:border-l">
      {onBack && (
        <button type="button" onClick={onBack} className="-ml-1 rounded-full p-1.5 text-wa-icon hover:bg-black/5 md:hidden" aria-label="Back to chats" data-noautoplay="">
          <BackIcon size={22} />
        </button>
      )}
      <Avatar size={40} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-base font-semibold leading-tight">Kiki</div>
        <div className="truncate text-xs leading-tight text-wa-muted">{subtitle}</div>
      </div>
      {onCall && (
        <button
          type="button"
          onClick={onCall}
          className="rounded-full p-2 text-wa-icon hover:bg-black/5"
          aria-label="Call Kiki"
          title="Voice call"
          data-noautoplay=""
        >
          <CallsIcon size={21} />
        </button>
      )}
      <div ref={ref} className="relative">
        <button
          type="button"
          className="rounded-full p-2 text-wa-icon hover:bg-black/5"
          aria-label="Menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <DotsIcon size={20} />
        </button>
        {open && (
          <div className="absolute right-0 top-11 min-w-[200px] overflow-hidden rounded-xl bg-white py-1.5 text-sm text-wa-ink shadow-lg" role="menu">
            {menu.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                className="block w-full px-5 py-2.5 text-left hover:bg-wa-panel"
                onClick={() => {
                  setOpen(false);
                  item.onClick();
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </header>
  );
}
