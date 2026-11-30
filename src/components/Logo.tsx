import Image from "next/image";

export function BoltIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M13.5 2 5 13.5h6L9.5 22 19 9.5h-6.2L13.5 2z" />
    </svg>
  );
}

/** The official EVGO wordmark (blue to green gradient). */
export function Logo() {
  return (
    <span className="inline-flex items-center gap-2">
      <Image
        src="/evgo-logo.png"
        alt="EVGO"
        width={333}
        height={96}
        priority
        className="h-7 w-auto min-[400px]:h-8 sm:h-9"
      />
    </span>
  );
}
