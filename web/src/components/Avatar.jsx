export default function Avatar({ size = 40 }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full bg-wa-green font-bold text-white"
      style={{ width: size, height: size, fontSize: size * 0.45 }}
      aria-hidden="true"
    >
      K
    </div>
  );
}
