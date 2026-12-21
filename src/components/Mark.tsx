// The Dulang mark: a low table seen from the side, with a domed dish on it.
// The table takes the text color of where it sits; the dish is always yolk.
// Sized by height. 1em tall in a headline is a bit more than its capital letters, so use .675em to sit on the baseline.
export default function Mark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 1.3 46 36.7" aria-hidden="true" focusable="false" className={className}>
      <circle cx="23" cy="4.6" r="3.3" className="fill-yolk" />
      <path d="M8 22a15 15 0 0 1 30 0z" className="fill-yolk" />
      <rect y="22" width="46" height="8" rx="4" fill="currentColor" />
      <rect x="6" y="30" width="8" height="8" rx="2" fill="currentColor" />
      <rect x="32" y="30" width="8" height="8" rx="2" fill="currentColor" />
    </svg>
  );
}
