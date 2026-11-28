export default function Toast({ message }) {
  if (!message) return null;
  return (
    <div
      className="pointer-events-none absolute inset-x-0 bottom-24 z-30 flex justify-center px-4"
      role="status"
      aria-live="assertive"
    >
      <div className="max-w-[90%] rounded-lg bg-[#323739] px-4 py-2.5 text-center text-sm text-white shadow-lg">
        {message}
      </div>
    </div>
  );
}
