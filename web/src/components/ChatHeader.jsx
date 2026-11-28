import { useEffect, useRef, useState } from 'react';
import Avatar from './Avatar.jsx';

export default function ChatHeader({ subtitle = 'online', menu = [] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  return (
    <header className="relative z-20 flex items-center gap-3 bg-wa-header px-3 py-2.5 text-white shadow">
      <Avatar size={40} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-base font-semibold leading-tight">Kiki</div>
        <div className="truncate text-xs leading-tight text-white/80">{subtitle}</div>
      </div>
      <div ref={ref} className="relative">
        <button
          type="button"
          className="rounded-full p-2 text-white/90 hover:bg-white/10"
          aria-label="Menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
            <circle cx="12" cy="5" r="2" />
            <circle cx="12" cy="12" r="2" />
            <circle cx="12" cy="19" r="2" />
          </svg>
        </button>
        {open && (
          <div className="absolute right-0 top-11 min-w-[180px] overflow-hidden rounded-md bg-white py-1 text-sm text-wa-ink shadow-lg" role="menu">
            {menu.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                className="block w-full px-4 py-2.5 text-left hover:bg-black/5"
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
