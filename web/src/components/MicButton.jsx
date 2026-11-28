// Placeholder hold-to-talk button. Recording is wired up in Phase 2.
export default function MicButton({ disabled = true }) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label="Hold to talk"
      className="flex h-12 w-12 items-center justify-center rounded-full bg-wa-teal text-white shadow-md transition disabled:opacity-60"
    >
      <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
        <path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z" />
      </svg>
    </button>
  );
}
