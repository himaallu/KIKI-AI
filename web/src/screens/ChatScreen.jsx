import ChatHeader from '../components/ChatHeader.jsx';
import StatusBanner from '../components/StatusBanner.jsx';
import MicButton from '../components/MicButton.jsx';

export default function ChatScreen({ status, statusError }) {
  return (
    <div className="flex h-full flex-col">
      <ChatHeader />
      <StatusBanner status={status} error={statusError} />

      <main className="chat-wallpaper flex-1 overflow-y-auto px-3 py-4" aria-label="Chat with Kiki">
        <div className="mx-auto mb-3 w-fit rounded-md bg-white/90 px-3 py-1 text-xs text-wa-muted shadow-sm">
          Today
        </div>
        <div className="mx-auto max-w-[90%] rounded-md bg-wa-notice px-3 py-2 text-center text-xs leading-snug text-[#54656F] shadow-sm">
          Kiki is your practice friend. No scores, no judging — just talk.
        </div>
      </main>

      <footer className="flex items-center gap-2 bg-[#F0F2F5] px-3 py-2">
        <div className="flex-1 rounded-full bg-white px-4 py-3 text-sm text-wa-muted">
          Hold the mic and speak to Kiki
        </div>
        <MicButton disabled />
      </footer>
    </div>
  );
}
