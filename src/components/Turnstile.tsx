import { useEffect, useRef, useState } from 'react';

// Cloudflare's spam check. It usually decides on its own; only a doubtful visitor is shown a box to tick.
// Each token works once, so the form bumps `round` after every failed send to get a fresh one.

type Options = {
  sitekey: string;
  action: string;
  appearance: 'interaction-only';
  size: 'flexible';
  theme: 'light';
  'refresh-expired': 'auto';
  callback: (token: string) => void;
  'expired-callback': () => void;
  'error-callback': () => void;
};
type Api = { render(el: HTMLElement, options: Options): string; reset(id: string): void; remove(id: string): void };
declare global { interface Window { turnstile?: Api } }

let script: Promise<Api> | null = null;
function loadApi() {
  script ??= new Promise<Api>((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    tag.async = true;
    tag.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('no turnstile')));
    tag.onerror = () => { script = null; tag.remove(); reject(new Error('turnstile did not load')); };
    document.head.appendChild(tag);
  });
  return script;
}

type Props = { siteKey: string; action: 'order' | 'reserve'; round: number; onToken: (token: string | null) => void };

export default function Turnstile({ siteKey, action, round, onToken }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<{ api: Api; id: string } | null>(null);
  const report = useRef(onToken);
  report.current = onToken;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let gone = false;
    loadApi().then((api) => {
      if (gone || !box.current) return;
      const id = api.render(box.current, {
        sitekey: siteKey,
        action,
        appearance: 'interaction-only',
        size: 'flexible',
        theme: 'light',
        'refresh-expired': 'auto',
        callback: (token) => { setFailed(false); report.current(token); },
        'expired-callback': () => report.current(null),
        'error-callback': () => { setFailed(true); report.current(null); },
      });
      widget.current = { api, id };
    }, () => { if (!gone) setFailed(true); });
    return () => {
      gone = true;
      if (widget.current) widget.current.api.remove(widget.current.id);
      widget.current = null;
    };
  }, [siteKey, action]);

  // A new round after a failed send: the old token was used up on the server
  useEffect(() => {
    if (round === 0 || !widget.current) return;
    report.current(null);
    widget.current.api.reset(widget.current.id);
  }, [round]);

  return (
    <div className="wide:col-span-2">
      <div ref={box} />
      {failed && <p role="alert" className="text-base font-bold">The spam check could not load. Allow challenges.cloudflare.com if you block it, then refresh the page.</p>}
    </div>
  );
}
