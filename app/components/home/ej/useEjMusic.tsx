import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Ehab Jasser — background music shared by the showcase and the product stage.
 *
 * Plays `url` on a loop while `active`, fading in and out. Starts on its own when
 * the browser allows sound, otherwise on the visitor's first tap, click or key
 * press. The visitor's mute choice is remembered (localStorage), and the playing
 * position carries over between pages (sessionStorage) so the piece continues
 * instead of restarting.
 */
const MUSIC_KEY = 'ej-music';
const TIME_KEY = 'ej-music-t';
const GESTURES = ['pointerdown', 'keydown', 'touchend'] as const;

function store(kind: 'local' | 'session', key: string, value?: string) {
  try {
    const s = kind === 'local' ? window.localStorage : window.sessionStorage;
    if (value === undefined) return s.getItem(key);
    s.setItem(key, value);
  } catch {
    /* storage blocked */
  }
  return null;
}

/** `play()` returns a promise in current browsers, nothing in older ones; always give a promise. */
function play(a: HTMLAudioElement): Promise<void> {
  try {
    return Promise.resolve(a.play());
  } catch (e) {
    return Promise.reject(e);
  }
}

export function useEjMusic(url: string | undefined, volume: number, active: boolean) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [wanted, setWanted] = useState(true); // the visitor has not muted
  const [audible, setAudible] = useState(false);

  useEffect(() => {
    if (store('local', MUSIC_KEY) === 'off') setWanted(false);
  }, []);

  // Pick up where the last page left off, and keep the position saved for the next page.
  useEffect(() => {
    const a = audioRef.current;
    if (!url || !a) return;
    const t = parseFloat(store('session', TIME_KEY) || '');
    if (Number.isFinite(t) && t > 0) {
      const seek = () => {
        try {
          a.currentTime = a.duration ? t % a.duration : t;
        } catch {
          /* not seekable yet */
        }
      };
      if (a.readyState >= 1) seek();
      else a.addEventListener('loadedmetadata', seek, { once: true });
    }
    const save = () => {
      if (a.currentTime > 0) store('session', TIME_KEY, String(a.currentTime));
    };
    const id = window.setInterval(save, 1000);
    window.addEventListener('pagehide', save);
    return () => {
      save();
      window.clearInterval(id);
      window.removeEventListener('pagehide', save);
      a.pause();
    };
  }, [url]);

  // Fade towards the target volume; play / pause at the ends of the fade.
  useEffect(() => {
    const a = audioRef.current;
    if (!url || !a) return;
    const on = wanted && active;
    let frame = 0;
    const fade = () => {
      const target = on ? volume : 0;
      const step = on ? 0.012 : 0.02;
      const v = a.volume + Math.sign(target - a.volume) * Math.min(step, Math.abs(target - a.volume));
      a.volume = Math.min(1, Math.max(0, v));
      if (Math.abs(a.volume - target) > 0.001) frame = requestAnimationFrame(fade);
      else if (!on) a.pause();
    };
    const start = () =>
      play(a).then(
        () => {
          setAudible(true);
          frame = requestAnimationFrame(fade);
        },
        () => setAudible(false)
      );
    const remove = () => GESTURES.forEach((ev) => window.removeEventListener(ev, unlock));
    function unlock() {
      remove();
      start();
    }
    if (on) {
      if (a.paused) a.volume = 0;
      play(a).then(
        () => {
          setAudible(true);
          frame = requestAnimationFrame(fade);
        },
        // Sound is blocked until the visitor interacts with the page.
        () => {
          setAudible(false);
          GESTURES.forEach((ev) => window.addEventListener(ev, unlock, { once: true }));
        }
      );
    } else {
      setAudible(false);
      frame = requestAnimationFrame(fade);
    }
    return () => {
      cancelAnimationFrame(frame);
      remove();
    };
  }, [url, wanted, active, volume]);

  const toggle = useCallback(() => {
    // Not heard yet (blocked) → this click is the gesture that starts it.
    const next = !audible;
    setWanted(next);
    store('local', MUSIC_KEY, next ? 'on' : 'off');
    if (next) if (audioRef.current) play(audioRef.current).then(() => setAudible(true), () => undefined);
  }, [audible]);

  if (!url) return { element: null, controls: undefined };
  return {
    // eslint-disable-next-line jsx-a11y/media-has-caption -- instrumental background music
    element: <audio ref={audioRef} className="ej-showcase__music" src={url} loop preload="auto" />,
    controls: { audible: audible && wanted, toggle },
  };
}
