import Avatar from './Avatar.jsx';

export default function ChatHeader() {
  return (
    <header className="flex items-center gap-3 bg-wa-header px-3 py-2.5 text-white shadow">
      <Avatar size={40} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-base font-semibold leading-tight">Kiki</div>
        <div className="text-xs leading-tight text-white/80">online</div>
      </div>
      <button
        type="button"
        className="rounded-full p-2 text-white/90 hover:bg-white/10"
        aria-label="Menu"
        disabled
      >
        <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="12" cy="19" r="2" />
        </svg>
      </button>
    </header>
  );
}
