// The WhatsApp-style left side: icon rail (desktop), list panel with Chats / Calls / Memory /
// Words, and the bottom tab bar on phones.
import { useEffect, useRef, useState } from 'react';
import Avatar from '../components/Avatar.jsx';
import { ContactAvatar } from '../screens/ContactChat.jsx';
import { agoToIso, CONTACT_CALLS, CONTACTS, contactById } from './contacts.js';
import {
  CallsIcon, ChatsIcon, DotsIcon, IncomingIcon, LockIcon, MemoryIcon, MicIcon, SearchIcon, SettingsIcon, TicksIcon, WordsIcon,
} from '../components/Icons.jsx';

export const TABS = [
  { key: 'chats', label: 'Chats', Icon: ChatsIcon },
  { key: 'calls', label: 'Calls', Icon: CallsIcon },
  { key: 'memory', label: 'Memory', Icon: MemoryIcon },
  { key: 'words', label: 'Words', Icon: WordsIcon },
];

export function chatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
  if (days <= 0) return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  if (days === 1) return 'Yesterday';
  if (days < 7) return d.toLocaleDateString('en-IN', { weekday: 'long' });
  return d.toLocaleDateString('en-IN');
}

function Badge({ n }) {
  if (!n) return null;
  return (
    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-wa-green px-1.5 text-[11px] font-bold text-white">
      {n > 99 ? '99+' : n}
    </span>
  );
}

function Menu({ items }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" className="rounded-full p-2 text-wa-icon hover:bg-black/5" aria-label="Menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <DotsIcon size={20} />
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-30 min-w-[190px] overflow-hidden rounded-xl bg-white py-1.5 text-sm text-wa-ink shadow-lg" role="menu">
          {items.map((item) => (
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
  );
}

// ---- Desktop icon rail ----
export function NavRail({ tab, onTab, unread, onOpenSettings, settingsOpen, user }) {
  const item = (active) =>
    `relative flex h-10 w-10 items-center justify-center rounded-full transition-colors ${active ? 'bg-[#D9DBDF] text-wa-ink' : 'text-wa-icon hover:bg-black/5'}`;
  return (
    <nav className="hidden w-16 shrink-0 flex-col items-center justify-between border-r border-wa-line bg-wa-panel py-3 md:flex" aria-label="Sections">
      <div className="flex flex-col items-center gap-2">
        {TABS.map(({ key, label, Icon }) => (
          <button key={key} type="button" title={label} aria-label={label} aria-current={tab === key && !settingsOpen ? 'page' : undefined} onClick={() => onTab(key)} className={item(tab === key && !settingsOpen)}>
            <Icon size={22} />
            {key === 'chats' && unread > 0 && (
              <span className="absolute -right-0.5 -top-0.5">
                <Badge n={unread} />
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="flex flex-col items-center gap-3">
        <button type="button" title="Settings" aria-label="Settings" onClick={onOpenSettings} className={item(settingsOpen)}>
          <SettingsIcon size={22} />
        </button>
        <div
          className="flex h-9 w-9 items-center justify-center rounded-full bg-[#DFE5E7] text-sm font-semibold text-wa-icon"
          title={user?.name || 'You'}
          aria-hidden="true"
        >
          {(user?.name || '?').charAt(0).toUpperCase()}
        </div>
      </div>
    </nav>
  );
}

// ---- Phone bottom tabs ----
export function BottomNav({ tab, onTab, unread }) {
  return (
    <nav className="flex shrink-0 border-t border-wa-line bg-white pb-safe pt-2 md:hidden" aria-label="Sections">
      {TABS.map(({ key, label, Icon }) => (
        <button key={key} type="button" onClick={() => onTab(key)} aria-current={tab === key ? 'page' : undefined} className="flex flex-1 flex-col items-center gap-1 text-[12px] font-medium text-wa-ink">
          <span className={`relative flex h-8 w-14 items-center justify-center rounded-full transition-colors ${tab === key ? 'bg-wa-pill' : ''}`}>
            <Icon size={21} strokeWidth={tab === key ? 2.2 : 1.8} />
            {key === 'chats' && unread > 0 && (
              <span className="absolute -right-1 -top-1">
                <Badge n={unread} />
              </span>
            )}
          </span>
          <span className={tab === key ? 'font-semibold' : ''}>{label}</span>
        </button>
      ))}
    </nav>
  );
}

function preview(m) {
  if (!m) return { text: 'Say hi to Kiki 👋' };
  if (m.meta?.callLog) return { icon: 'call', text: 'Voice call' };
  if (m.meta?.recap) return { text: '📝 Call recap' };
  return { mine: m.role === 'user', voice: Boolean(m.meta?.voice), text: m.text };
}

const PinIcon = (p) => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-label="Pinned" {...p}>
    <path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1Z" />
  </svg>
);

function ContactRow({ contact, active, onOpen }) {
  const last = contact.messages[contact.messages.length - 1];
  return (
    <button type="button" onClick={onOpen} className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors ${active ? 'bg-[#F0F2F5]' : 'hover:bg-[#F5F6F6]'}`}>
      <ContactAvatar contact={contact} size={48} />
      <div className="min-w-0 flex-1 border-b border-wa-line pb-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[16px] text-wa-ink">{contact.name}</span>
          <span className="shrink-0 text-xs text-wa-muted">{chatTime(agoToIso(contact.minsAgo))}</span>
        </div>
        <div className="mt-0.5 flex min-w-0 items-center gap-1 text-[14px] text-wa-muted">
          {last.me && <TicksIcon size={16} className="shrink-0 text-[#53BDEB]" />}
          {contact.voice && !last.me ? (
            <>
              <MicIcon size={15} className="shrink-0 text-[#53BDEB]" />
              <span className="truncate">{contact.voice}</span>
            </>
          ) : (
            <span className="truncate">{last.who ? `${last.who}: ` : ''}{last.text}</span>
          )}
        </div>
      </div>
    </button>
  );
}

function ChatsList({ messages, unread, onOpenChat, chatOpen, openContact, onOpenContact }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const last = [...messages].reverse().find((m) => !m.meta?.daySeparator);
  const p = preview(last);
  const q = query.trim().toLowerCase();
  const show = (!q || 'kiki'.includes(q) || messages.some((m) => m.text?.toLowerCase().includes(q))) && (filter === 'all' || unread > 0);
  const contacts = filter === 'unread' ? [] : CONTACTS.filter((c) => !q || c.name.toLowerCase().includes(q) || c.messages.some((m) => m.text.toLowerCase().includes(q)));
  return (
    <>
      <div className="px-3 pb-2">
        <label className="flex h-9 items-center gap-3 rounded-lg bg-wa-panel px-3 text-wa-icon">
          <SearchIcon size={17} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search"
            className="min-w-0 flex-1 bg-transparent text-sm text-wa-ink outline-none placeholder:text-wa-muted"
            aria-label="Search chats"
          />
        </label>
        <div className="mt-2 flex gap-2">
          {['all', 'unread'].map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-full px-3 py-1 text-[13px] ${filter === f ? 'bg-wa-pill font-medium text-[#0A5C36]' : 'bg-wa-panel text-wa-muted hover:bg-[#E3E6EA]'}`}
            >
              {f === 'all' ? 'All' : 'Unread'}
            </button>
          ))}
        </div>
      </div>
      {show ? (
        <button
          type="button"
          onClick={onOpenChat}
          className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors ${chatOpen ? 'bg-[#F0F2F5]' : 'hover:bg-[#F5F6F6]'}`}
        >
          <Avatar size={48} />
          <div className="min-w-0 flex-1 border-b border-wa-line pb-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate text-[16px] font-medium text-wa-ink">Kiki ✨</span>
              <span className={`shrink-0 text-xs ${unread ? 'font-semibold text-wa-green' : 'text-wa-muted'}`}>{chatTime(last?.created_at)}</span>
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1 text-[14px] text-wa-muted">
                {p.mine && <TicksIcon size={16} className="shrink-0 text-[#53BDEB]" />}
                {p.icon === 'call' && <CallsIcon size={14} className="shrink-0" />}
                {p.voice && <MicIcon size={15} className={`shrink-0 ${p.mine ? '' : 'text-wa-accent'}`} />}
                <span className="truncate">{p.text}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1">
                {!unread && <PinIcon className="text-wa-muted" />}
                <Badge n={unread} />
              </span>
            </div>
          </div>
        </button>
      ) : null}
      {contacts.map((c) => (
        <ContactRow key={c.id} contact={c} active={openContact === c.id} onOpen={() => onOpenContact(c.id)} />
      ))}
      {!show && !contacts.length && (
        <p className="px-6 py-8 text-center text-sm text-wa-muted">{filter === 'unread' ? 'No unread chats' : 'No chats found'}</p>
      )}
      <p className="mt-6 flex items-center justify-center gap-1.5 px-6 text-center text-xs text-wa-muted">
        <LockIcon size={13} /> Practice without judgement. No scores, ever.
      </p>
    </>
  );
}

function CallsList({ user, map, onStartCall }) {
  const ready = user?.step === 'ready';
  return (
    <>
      <button
        type="button"
        disabled={!ready}
        onClick={onStartCall}
        className="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-[#F5F6F6] disabled:opacity-50"
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-wa-accent text-white">
          <CallsIcon size={22} />
        </span>
        <span className="min-w-0">
          <span className="block text-[16px] font-medium text-wa-ink">Call Kiki now</span>
          <span className="block truncate text-[13px] text-wa-muted">
            {ready ? (user.call_time ? `Kiki also calls you every day at ${user.call_time}` : 'A 5-minute practice call') : 'Finish chatting with Kiki first'}
          </span>
        </span>
      </button>
      <h3 className="px-4 pb-1 pt-4 text-[15px] font-medium text-wa-ink">Recent</h3>
      {!map?.calls?.length && <p className="px-4 py-3 text-sm text-wa-muted">No calls yet.</p>}
      {map?.calls?.map((c) => (
        <div key={c.id} className="flex items-center gap-3 px-3 py-2">
          <Avatar size={44} />
          <div className="min-w-0 flex-1 border-b border-wa-line pb-2">
            <div className="text-[16px] text-wa-ink">Kiki</div>
            <div className="flex items-center gap-1 text-[13px] text-wa-muted">
              <IncomingIcon size={15} className="text-wa-green" />
              {chatTime(c.startedAt)}
              {chatTime(c.startedAt).includes(':') ? '' : `, ${new Date(c.startedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`}
            </div>
          </div>
          <div className="shrink-0 border-b border-wa-line pb-2 text-right text-xs text-wa-muted">
            {c.minutes ? `${c.minutes} min` : '—'}
            <br />
            {c.targetWords ? `${c.targetWords} words` : `${c.lines} lines`}
          </div>
        </div>
      ))}
      {CONTACT_CALLS.map((c) => {
        const who = contactById(c.contact);
        const iso = agoToIso(c.minsAgo);
        return (
          <div key={c.id} className="flex items-center gap-3 px-3 py-2">
            <ContactAvatar contact={who} size={44} />
            <div className="min-w-0 flex-1 border-b border-wa-line pb-2">
              <div className={`text-[16px] ${c.kind === 'missed' ? 'text-[#EA0038]' : 'text-wa-ink'}`}>{who.name}</div>
              <div className="flex items-center gap-1 text-[13px] text-wa-muted">
                <IncomingIcon size={15} className={c.kind === 'missed' ? 'text-[#EA0038]' : 'text-wa-green'} style={c.kind === 'outgoing' ? { transform: 'rotate(180deg)' } : undefined} />
                {chatTime(iso)}, {new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
              </div>
            </div>
            <div className="shrink-0 border-b border-wa-line pb-2 text-right text-xs text-wa-muted">{c.duration || 'Missed'}</div>
          </div>
        );
      })}
    </>
  );
}

function MemorySide({ map, user }) {
  if (!map) return <p className="px-4 py-6 text-sm text-wa-muted">Loading…</p>;
  const p = map.person;
  return (
    <div className="space-y-3 px-3 pb-4">
      <div className="rounded-xl bg-wa-panel p-3">
        <div className="text-[15px] font-semibold text-wa-ink">{user?.name || p.name || 'You'}</div>
        <div className="mt-0.5 text-[13px] text-wa-muted">
          {p.mother && p.target ? `${p.mother} → ${p.target}` : 'Language not chosen yet'}
          {p.goal ? ` · ${p.goal}` : ''}
        </div>
        <div className="mt-2 text-[13px] text-wa-ink">
          {map.stats.facts} things remembered · {map.stats.calls} calls · {map.stats.canSay} words you can say
        </div>
      </div>
      {map.groups.map((g) => (
        <div key={g.key} className="flex items-start gap-3 px-1">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[17px]" style={{ background: `${g.color}22` }}>
            {g.emoji}
          </span>
          <div className="min-w-0 flex-1 border-b border-wa-line pb-2.5">
            <div className="flex justify-between text-[15px] text-wa-ink">
              {g.label}
              <span className="text-xs text-wa-muted">{g.entities.reduce((n, e) => n + e.facts.length, 0)}</span>
            </div>
            <div className="truncate text-[13px] text-wa-muted">{g.entities.map((e) => e.name).join(', ')}</div>
          </div>
        </div>
      ))}
      {!map.groups.length && <p className="px-1 text-sm text-wa-muted">As you talk, Kiki files what you share here: people, plans, places, feelings…</p>}
    </div>
  );
}

function WordsSide({ map }) {
  return (
    <div className="px-4 pb-4 text-sm text-wa-ink">
      <p className="text-wa-muted">Words you’ve heard or used on calls. Use a word 3 times and it moves to “Can say”.</p>
      {map && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-wa-panel p-3">
            <div className="text-2xl font-bold tabular-nums text-wa-teal">{map.stats.understands}</div>
            <div className="text-xs text-wa-muted">Understands</div>
          </div>
          <div className="rounded-xl bg-wa-panel p-3">
            <div className="text-2xl font-bold tabular-nums text-[#0B6B3A]">{map.stats.canSay}</div>
            <div className="text-xs text-wa-muted">Can say</div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Sidebar({
  tab, onTab, isDesktop, user, messages, unread, onOpenChat, chatOpen, onStartCall, map, onOpenSettings, onReset, mobileMemory, mobileWords,
  openContact, onOpenContact,
}) {
  const title = { chats: 'Chats', calls: 'Calls', memory: 'Memory', words: 'My words' }[tab];
  const fullBleed = !isDesktop && (tab === 'memory' || tab === 'words');
  return (
    <aside className="flex h-full w-full flex-col border-r border-wa-line bg-white md:w-[340px] lg:w-[400px] xl:w-[440px]">
      <header className="flex h-[60px] shrink-0 items-center justify-between pl-4 pr-2">
        <h1 className={`text-[22px] font-bold ${!isDesktop && tab === 'chats' ? 'text-wa-teal' : 'text-wa-ink'}`}>
          {!isDesktop && tab === 'chats' ? 'KIKI' : title}
        </h1>
        <Menu
          items={[
            { label: 'Settings', onClick: onOpenSettings },
            { label: 'Reset demo', onClick: onReset },
          ]}
        />
      </header>
      <div className={`relative min-h-0 flex-1 ${fullBleed ? '' : 'overflow-y-auto'}`}>
        {tab === 'chats' && (
          <ChatsList messages={messages} unread={unread} onOpenChat={onOpenChat} chatOpen={chatOpen} openContact={openContact} onOpenContact={onOpenContact} />
        )}
        {tab === 'calls' && <CallsList user={user} map={map} onStartCall={onStartCall} />}
        {tab === 'memory' && (isDesktop ? <MemorySide map={map} user={user} /> : mobileMemory)}
        {tab === 'words' && (isDesktop ? <WordsSide map={map} /> : mobileWords)}
      </div>
      <BottomNav tab={tab} onTab={onTab} unread={unread} />
    </aside>
  );
}
