// Shows which features are running on fallbacks. Uses the exact words "key not set"
// (hackathon rule) so reviewers can see why a feature is in demo/browser mode.
export function bannerMessages(status, error) {
  if (error) return [{ tone: 'error', text: 'Server not reachable — retrying…' }];
  if (!status) return [];
  const out = [];
  if (status.llm === 'not_set') out.push({ tone: 'info', text: 'Demo mode — LLM key not set' });
  if (status.stt === 'browser' || status.tts === 'browser') {
    out.push({ tone: 'info', text: 'Browser voice in use — SARVAM_API_KEY key not set' });
  }
  return out;
}

export default function StatusBanner({ status, error }) {
  const messages = bannerMessages(status, error);
  if (!messages.length) return null;
  return (
    <div className="flex flex-col gap-px border-b border-black/5" role="status" aria-live="polite">
      {messages.map((m) => (
        <div
          key={m.text}
          className={
            'px-3 py-1.5 text-center text-xs font-medium ' +
            (m.tone === 'error' ? 'bg-red-100 text-red-800' : 'bg-wa-notice text-[#54656F]')
          }
        >
          {m.text}
        </div>
      ))}
    </div>
  );
}
