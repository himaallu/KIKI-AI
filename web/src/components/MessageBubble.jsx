import Avatar from './Avatar.jsx';
import Waveform from './Waveform.jsx';
import { estimateMs } from '../voice/player.js';
import RecapCard from '../screens/RecapCard.jsx';

function clock(iso) {
  const d = iso ? new Date(iso) : new Date();
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function duration(ms) {
  const s = Math.max(1, Math.round((ms || 0) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const Ticks = () => (
  <svg viewBox="0 0 16 11" width="16" height="11" className="text-[#53BDEB]" aria-label="Read">
    <path fill="currentColor" d="M11.07.66 5.38 7.44 2.9 5.07 1.85 6.16l3.6 3.45L12.2 1.61zM14.15.66 8.46 7.44l-.64-.62-1.05 1.1 1.77 1.69L15.28 1.61z" />
  </svg>
);

const PlayIcon = ({ playing }) =>
  playing ? (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true">
      <path d="M8 5.5v13a1 1 0 0 0 1.52.85l10.4-6.5a1 1 0 0 0 0-1.7L9.52 4.65A1 1 0 0 0 8 5.5Z" />
    </svg>
  );

function CallOffer({ message, live, onAnswer }) {
  const answered = message.meta.answered;
  const btn = 'flex flex-1 items-center justify-center gap-1.5 py-2.5 text-sm font-semibold transition disabled:cursor-default';
  return (
    <div className="mt-1.5 flex divide-x divide-black/10 border-t border-black/10">
      <button
        type="button"
        disabled={!live}
        onClick={() => onAnswer(message, 'yes')}
        className={`${btn} ${live ? 'text-wa-teal active:bg-black/5' : answered === 'yes' ? 'text-wa-teal' : 'text-wa-muted/60'}`}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
          <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" />
        </svg>
        Yes{answered === 'yes' ? ' ✓' : ''}
      </button>
      <button
        type="button"
        disabled={!live}
        onClick={() => onAnswer(message, 'not_now')}
        className={`${btn} ${live ? 'text-wa-teal active:bg-black/5' : answered === 'not_now' ? 'text-wa-teal' : 'text-wa-muted/60'}`}
      >
        Not now{answered === 'not_now' ? ' ✓' : ''}
      </button>
    </div>
  );
}

export default function MessageBubble({ message, playing, playbackLabel, progress, onPlay, liveOfferId, onAnswerOffer, onOpenWords }) {
  if (message.meta?.daySeparator) {
    return (
      <div className="my-2 w-fit self-center rounded-md bg-white/90 px-3 py-1 text-xs text-wa-muted shadow-sm">{message.meta.daySeparator}</div>
    );
  }

  if (message.meta?.recap) {
    return (
      <div className="relative w-[88%] self-start rounded-lg rounded-tl-none bg-white px-3 pb-2 pt-2.5 shadow-[0_1px_0.5px_rgba(0,0,0,0.13)]">
        <RecapCard recap={message.meta.recap} onOpenWords={onOpenWords} compact />
        <div className="mt-1 text-right text-[11px] text-wa-muted">{clock(message.created_at)}</div>
      </div>
    );
  }

  if (message.meta?.callLog) {
    const sec = message.meta.callLog.durationSec || 0;
    return (
      <div className="my-1 flex w-fit items-center gap-2 self-center rounded-lg bg-white px-3 py-1.5 text-[13px] text-wa-ink shadow-[0_1px_0.5px_rgba(0,0,0,0.13)]">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" className="text-wa-teal" aria-hidden="true">
          <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" />
        </svg>
        <span>
          Voice call with Kiki · {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}
        </span>
        <span className="text-[11px] text-wa-muted">{clock(message.created_at)}</span>
      </div>
    );
  }

  const mine = message.role === 'user';
  const isVoice = message.meta?.voice;
  const isOffer = message.meta?.offer === 'call';

  const bubble =
    'relative max-w-[85%] rounded-lg px-2 pb-1.5 pt-1.5 shadow-[0_1px_0.5px_rgba(0,0,0,0.13)] ' +
    (mine ? 'self-end rounded-tr-none bg-wa-me' : 'self-start rounded-tl-none bg-white');

  const meta = (
    <span className="ml-2 inline-flex translate-y-1 items-center gap-1 whitespace-nowrap text-[11px] text-wa-muted">
      {clock(message.created_at)}
      {mine && <Ticks />}
    </span>
  );

  if (!isVoice) {
    return (
      <div className={bubble}>
        <span className="px-1 text-[15px] leading-snug">{message.text}</span>
        {meta}
      </div>
    );
  }

  const ms = mine ? message.meta.durationMs : estimateMs(message.text);
  return (
    <div className={`${bubble} w-[85%]`}>
      <div className="flex items-center gap-2 px-1">
        {mine ? (
          <div className="relative">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#7FBF8E] text-white">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                <path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z" />
              </svg>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onPlay(message)}
            className="flex h-9 w-9 shrink-0 items-center justify-center text-[#8696A0]"
            aria-label={playing ? 'Stop voice note' : 'Play voice note'}
          >
            <PlayIcon playing={playing} />
          </button>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <Waveform seed={message.id} progress={playing ? progress : 0} tone={mine ? 'me' : 'kiki'} />
          <div className="mt-0.5 flex justify-between text-[11px] text-wa-muted">
            <span>{duration(ms)}</span>
            {playing && <span>{playbackLabel}</span>}
          </div>
        </div>
        {!mine && (
          <div className="relative">
            <Avatar size={44} />
            <span className="absolute -bottom-0.5 -left-1 flex h-4 w-4 items-center justify-center rounded-full bg-white text-wa-teal">
              <svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor" aria-hidden="true">
                <path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z" />
              </svg>
            </span>
          </div>
        )}
      </div>
      {/* Transcript, like WhatsApp's voice-message transcription */}
      <div className="mt-1 border-t border-black/5 px-1 pt-1 text-[14px] leading-snug text-wa-ink/90">
        {message.text}
        {meta}
      </div>
      {isOffer && <CallOffer message={message} live={message.id === liveOfferId} onAnswer={onAnswerOffer} />}
    </div>
  );
}

export function PendingBubble() {
  return (
    <div className="relative self-start rounded-lg rounded-tl-none bg-white px-3 py-2.5 shadow-[0_1px_0.5px_rgba(0,0,0,0.13)]">
      <div className="flex items-center gap-1" aria-label="Kiki is recording a voice note">
        {[0, 150, 300].map((d) => (
          <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-[#8696A0]" style={{ animationDelay: `${d}ms` }} />
        ))}
      </div>
    </div>
  );
}
