// A sample contact's chat: read-only, with a nudge back to Kiki.
import { BackIcon, TicksIcon } from '../components/Icons.jsx';
import { agoToIso } from '../layout/contacts.js';

export function ContactAvatar({ contact, size = 48 }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, background: contact.color, fontSize: size * (contact.initials.length > 1 ? 0.34 : 0.42) }}
      aria-hidden="true"
    >
      {contact.initials}
    </div>
  );
}

const time = (minsAgo) => new Date(agoToIso(minsAgo)).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

export default function ContactChat({ contact, onBack, onOpenKiki }) {
  return (
    <div className="absolute inset-0 z-10 flex flex-col">
      <header className="flex h-[60px] shrink-0 items-center gap-3 border-b border-wa-line bg-wa-panel px-3 text-wa-ink md:border-l">
        <button type="button" onClick={onBack} className="-ml-1 rounded-full p-1.5 text-wa-icon hover:bg-black/5 md:hidden" aria-label="Back to chats">
          <BackIcon size={22} />
        </button>
        <ContactAvatar contact={contact} size={40} />
        <div className="min-w-0">
          <div className="truncate text-base font-semibold leading-tight">{contact.name}</div>
          <div className="truncate text-xs text-wa-muted">{contact.lastSeen}</div>
        </div>
      </header>
      <main className="chat-wallpaper flex-1 overflow-y-auto px-3 py-3 md:px-[6%] lg:px-[9%]">
        <div className="flex flex-col gap-1.5">
          {contact.messages.map((m, i) => (
            <div
              key={i}
              className={`relative max-w-[85%] rounded-lg px-2.5 pb-1.5 pt-1.5 text-[14.5px] shadow-[0_1px_0.5px_rgba(0,0,0,0.13)] md:max-w-[65%] ${
                m.me ? 'self-end rounded-tr-none bg-wa-me' : 'self-start rounded-tl-none bg-white'
              }`}
            >
              {m.who && <div className="text-[12.5px] font-semibold" style={{ color: contact.color }}>{m.who}</div>}
              <span className="text-wa-ink">{m.text}</span>
              <span className="float-right ml-2 mt-1.5 flex items-center gap-0.5 text-[11px] text-wa-muted">
                {time(m.minsAgo)}
                {m.me && <TicksIcon size={15} className="text-[#53BDEB]" />}
              </span>
            </div>
          ))}
        </div>
      </main>
      <div className="flex items-center justify-center gap-2 bg-wa-panel px-4 py-3 pb-safe text-center text-[13px] text-wa-muted">
        <span>This is a sample contact. Practise speaking with Kiki.</span>
        <button type="button" onClick={onOpenKiki} className="shrink-0 rounded-full bg-wa-accent px-3 py-1.5 text-xs font-semibold text-white">
          Open Kiki
        </button>
      </div>
    </div>
  );
}
