// Shows which features are running on fallbacks. Uses the exact words "key not set"
// (hackathon rule) so reviewers can see why a feature is in demo/browser mode.
const PROVIDER_NAME = { gemini: 'Gemini', openai: 'OpenAI', anthropic: 'Claude' };

export function bannerMessages(status, error, usage) {
  if (error) return [{ tone: 'error', text: 'Server not reachable — retrying…' }];
  if (!status) return [];
  const out = [];
  if (status.llm === 'not_set') out.push({ tone: 'info', text: 'Demo mode — LLM key not set' });
  // Kiki's voice: the browser's, unless a TTS provider (Sarvam, or Gemini with its key) is on.
  if (status.tts === 'browser' && !status.sarvamKeySet) {
    out.push({ tone: 'info', text: 'Browser voice in use — SARVAM_API_KEY key not set' });
  }
  if (usage?.enabled) {
    const name = PROVIDER_NAME[usage.provider] || 'AI';
    const limitedToday = usage.today?.rateLimited > 0;
    if (usage.limitReached) {
      out.push({ tone: 'warn', text: `${name} daily limit reached — Kiki uses the demo script until it resets` });
    } else if (limitedToday || usage.remainingToday === 0) {
      out.push({ tone: 'error', text: `${name} daily quota used up — calls end early until it resets` });
    } else if (usage.remainingToday != null && usage.remainingToday <= 20) {
      out.push({ tone: 'warn', text: `${name}: only ${usage.remainingToday} requests left today` });
    }
  }
  return out;
}

export default function StatusBanner({ status, error, usage }) {
  const messages = bannerMessages(status, error, usage);
  if (!messages.length) return null;
  return (
    <div className="flex flex-col gap-px border-b border-black/5" role="status" aria-live="polite">
      {messages.map((m) => (
        <div
          key={m.text}
          className={
            'px-3 py-1.5 text-center text-xs font-medium ' +
            (m.tone === 'error' ? 'bg-red-100 text-red-800' : m.tone === 'warn' ? 'bg-orange-100 text-orange-900' : 'bg-wa-notice text-[#54656F]')
          }
        >
          {m.text}
        </div>
      ))}
    </div>
  );
}
