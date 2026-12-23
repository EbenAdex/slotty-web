import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-[60vh] bg-[#070707] text-white flex flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="text-xs font-mono uppercase tracking-widest text-[#9ee04a]">404</p>
      <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Page not found</h1>
      <p className="text-sm text-white/60 max-w-md">
        This event, host profile, or page may have moved or no longer exists.
      </p>
      <Link
        href="/events"
        className="rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] px-5 py-2.5 text-xs font-mono font-extrabold uppercase text-black"
      >
        Explore Events
      </Link>
    </div>
  );
}