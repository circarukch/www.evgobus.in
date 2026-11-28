export function BoltIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M13.5 2 5 13.5h6L9.5 22 19 9.5h-6.2L13.5 2z" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 font-extrabold tracking-tight text-white">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-volt-500 text-navy-950">
        <BoltIcon className="h-5 w-5" />
      </span>
      <span className="text-lg leading-none">
        EVGO<span className="font-semibold text-volt-400"> bus</span>
      </span>
    </span>
  );
}
