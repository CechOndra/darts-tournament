/** A tennis ball. Inside text it is as big as the text around it. */
export function TennisBall({ label, size, className = 'inline-block size-[1em] shrink-0' }: { label?: string; /** Inside another svg. */ size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <circle cx="12" cy="12" r="11" fill="#d4ee3a" stroke="#6b7d0a" strokeWidth="1.2" />
      <path d="M4.3 4.2c5 4 5 11.6 0 15.6M19.7 4.2c-5 4-5 11.6 0 15.6" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
