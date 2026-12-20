import type { Told } from '../../lib/floor';

// Shown after a booking is answered: the text to the guest, ready to send
export default function TextGuest({ told }: { told: Told | null }) {
  return (
    <div aria-live="polite">
      {told && (
        <p className="mb-3 flex flex-wrap items-center gap-x-3 rounded-[14px] bg-paper px-4 py-2">
          <strong>{told.text}</strong>
          <a href={`sms:${told.mobile}?body=${encodeURIComponent(told.message)}`} className="inline-flex min-h-11 items-center font-bold underline">Text {told.mobile}</a>
        </p>
      )}
    </div>
  );
}
