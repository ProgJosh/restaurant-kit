import { useCallback, useEffect, useRef, useState } from 'react';

// A two-note ding made in the browser, so there is no sound file to load.
// Browsers stay silent until someone has touched the page, so `ready` says whether it can be heard.
export default function useChime() {
  const audio = useRef<AudioContext | null>(null);
  const [ready, setReady] = useState(false);

  const unlock = useCallback(() => {
    audio.current?.resume().catch(() => {});
  }, []);

  useEffect(() => {
    const context = new AudioContext();
    audio.current = context;
    const update = () => setReady(context.state === 'running');
    context.onstatechange = update;
    update();
    document.addEventListener('pointerdown', unlock);
    document.addEventListener('keydown', unlock);
    return () => {
      document.removeEventListener('pointerdown', unlock);
      document.removeEventListener('keydown', unlock);
      context.close();
    };
  }, [unlock]);

  const play = useCallback(() => {
    const context = audio.current;
    if (context?.state !== 'running') return;
    [880, 1175].forEach((pitch, i) => {
      const start = context.currentTime + i * 0.18;
      const note = context.createOscillator();
      const volume = context.createGain();
      note.frequency.value = pitch;
      volume.gain.setValueAtTime(0.25, start);
      volume.gain.exponentialRampToValueAtTime(0.001, start + 0.5);
      note.connect(volume).connect(context.destination);
      note.start(start);
      note.stop(start + 0.5);
    });
  }, []);

  return { ready, play, unlock };
}
