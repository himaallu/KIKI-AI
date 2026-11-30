// "Kiki's voice": choose from the voices this browser/device offers. Tapping a voice
// selects it and plays a short sample. The choice is remembered on this device.
import { useEffect, useState } from 'react';
import * as player from '../voice/player.js';

export default function VoicePicker({ open, onClose, provider, sample, playingId }) {
  const [options, setOptions] = useState(() => player.listVoiceOptions());
  const [selected, setSelected] = useState(() => player.getPreferredVoice() || '');

  useEffect(() => {
    if (!open) return undefined;
    setOptions(player.listVoiceOptions());
    setSelected(player.getPreferredVoice() || '');
    return player.onVoicesChanged(() => setOptions(player.listVoiceOptions()));
  }, [open]);

  const [previewError, setPreviewError] = useState(false);
  useEffect(() => {
    if (!open) return;
    setPreviewError(false);
    return player.onPlaybackError(({ id }) => {
      if (id === 'provider-preview') setPreviewError(true);
    });
  }, [open]);
  if (!open) return null;

  const choose = (name) => {
    setSelected(name);
    player.setPreferredVoice(name || null);
    player.preview(name || player.autoVoiceName());
  };

  const autoName = player.autoVoiceName();
  const autoLabel = options.find((o) => o.name === autoName)?.label || autoName || 'browser default';

  const Row = ({ name, label, detail, badge }) => {
    const active = selected === name;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={active}
        onClick={() => choose(name)}
        className={`flex w-full items-center gap-3 px-4 py-3 text-left transition active:bg-black/5 ${active ? 'bg-[#E7F5F2]' : ''}`}
      >
        <span
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${active ? 'border-wa-teal' : 'border-[#8696A0]'}`}
          aria-hidden="true"
        >
          {active && <span className="h-2.5 w-2.5 rounded-full bg-wa-teal" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] text-wa-ink">
            {label}
            {badge && <span className="ml-2 rounded bg-wa-teal/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-wa-teal">{badge}</span>}
          </span>
          <span className="block truncate text-xs text-wa-muted">{detail}</span>
        </span>
        <span className="shrink-0 text-wa-teal" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
            <path d="M8 5.5v13a1 1 0 0 0 1.52.85l10.4-6.5a1 1 0 0 0 0-1.7L9.52 4.65A1 1 0 0 0 8 5.5Z" />
          </svg>
        </span>
      </button>
    );
  };

  return (
    <div className="absolute inset-0 z-40 flex flex-col justify-end bg-black/40" onClick={onClose} data-noautoplay="">
      <div
        className="flex max-h-[80%] flex-col rounded-t-2xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Kiki's voice"
      >
        <div className="flex items-center justify-between border-b border-black/5 px-4 py-3">
          <div>
            <div className="text-base font-semibold text-wa-ink">Kiki’s voice</div>
            <div className="text-xs text-wa-muted">{provider ? `Kiki’s replies use ${provider}.` : 'Tap a voice to hear it. Voices come from your browser.'}</div>
          </div>
          <button
            type="button"
            onClick={() => {
              player.stop();
              onClose();
            }}
            className="rounded-full bg-wa-teal px-4 py-1.5 text-sm font-semibold text-white"
          >
            Done
          </button>
        </div>
        {provider && sample && (
          <div className="border-b px-4 py-3">
            <button className="font-semibold text-wa-teal" onClick={() => {
              setPreviewError(false);
              if (playingId === sample.id) player.stop();
              else player.play(sample);
            }}>{playingId === sample.id ? 'Stop preview' : `Preview ${provider} voice`}</button>
            {previewError && <p role="status">The cloud voice could not play. Tap to retry.</p>}
          </div>
        )}
        {provider && <p className="px-4 pt-3 text-xs text-wa-muted">Backup browser voices</p>}
        <div className="overflow-y-auto py-1" role="radiogroup">
          <Row name="" label="Automatic" detail={`Best available: ${autoLabel}`} badge="Recommended" />
          {options.map((o) => (
            <Row key={o.name} name={o.name} label={o.label} detail={o.detail} />
          ))}
          {!options.length && (
            <p className="px-4 py-6 text-center text-sm text-wa-muted">This browser didn’t report any voices yet.</p>
          )}
        </div>
        <p className="border-t border-black/5 px-4 py-2.5 text-[11px] leading-snug text-wa-muted">
          On a Mac you can add better voices in System Settings → Accessibility → Spoken Content → System voice →
          Manage Voices (e.g. English (India) “Isha” or “Veena”), then reload this page.
        </p>
      </div>
    </div>
  );
}
