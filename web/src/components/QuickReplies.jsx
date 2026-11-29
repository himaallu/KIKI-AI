// Backup tap targets for onboarding (voice stays the main input).
export default function QuickReplies({ label, options, onPick, disabled }) {
  if (!options?.length) return null;
  return (
    <div className="border-t border-black/5 bg-[#F0F2F5] px-3 pt-2">
      {label && <div className="mb-1.5 text-[11px] text-wa-muted">{label}</div>}
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            disabled={disabled}
            onClick={() => onPick(o.value)}
            className="rounded-full border border-wa-teal/30 bg-white px-3 py-1.5 text-sm font-medium text-wa-teal shadow-sm transition active:scale-95 disabled:opacity-50"
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
