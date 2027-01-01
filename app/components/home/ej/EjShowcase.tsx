import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useDocumentClass } from '@salla.sa/twilight-theme-engine/hooks/useDocumentClass';
import { useTranslation } from '@salla.sa/twilight-theme-engine/i18n';
import { getCdnImageSrcSet, getCdnImageUrl } from '@salla.sa/twilight-theme-engine/utils/cdn-image';
import { parseSlideVideo, youtubeEmbedUrl, type SlideVideo } from '../../../lib/slideVideo';
import { useMotionAllowed } from '../../../hooks/useMotionAllowed';
import { useHydrated } from '../../../hooks/useHydrated';
import { EjButton, Placeholder, fieldLink, text } from './shared';
import { useEjMusic } from './useEjMusic';

/**
 * Ehab Jasser — Showcase (`home.ej-showcase`).
 *
 * Three full-screen screens stacked one under the other, like the reference site.
 * Each screen holds several photos and videos that play one after another
 * (crossfade): a photo stays `image_seconds` (or its own `seconds`), a video file
 * plays to its end, a YouTube video stays `seconds` (20 by default). Only the
 * screen in view plays; the others pause, so phones don't download every video.
 * Controls (small, at the bottom): pause, sound, fullscreen, one progress bar per item,
 * and side dots that stay in view while the three screens scroll by.
 * Scrolling between screens follows the reference: the media moves at about a
 * quarter of the scroll speed (the next screen slides over it) and the text of
 * each screen fades up as it comes into view.
 * Optional background music (`music_url`) plays while the showcase is on screen;
 * the sound button mutes it.
 */

const SLIDE_WIDTHS = [640, 828, 1080, 1280, 1920] as const;
const YOUTUBE_DEFAULT_SECONDS = 20;

export interface MediaItem {
  image?: string;
  mobile_image?: string;
  video?: string;
  seconds?: number | string;
  /** Show the whole photo / video on wide screens (for portrait media) over a blurred copy. */
  contain?: boolean;
}

export interface ScreenData {
  media: MediaItem[];
  eyebrow?: string;
  title?: string;
  text?: string;
  button?: string;
  url?: string;
}

export interface EjShowcaseProps {
  /** Screens built by the caller (collection pages); when set, the `sN_*` fields of `data` are ignored. */
  screens?: ScreenData[];
  data: {
    image_seconds?: number | string;
    header_over?: boolean;
    white_logo?: boolean;
    show_dots?: boolean;
    position?: number;
    music_url?: string;
    music_volume?: number | string;
    [key: string]: unknown;
  };
}

function seconds(value: unknown): number | undefined {
  const n = typeof value === 'string' ? parseFloat(value) : typeof value === 'number' ? value : NaN;
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function screensFrom(data: EjShowcaseProps['data']): ScreenData[] {
  const screens: ScreenData[] = [];
  for (const n of [1, 2, 3]) {
    // Screen 1 is always on; 2 and 3 unless switched off (missing counts as on).
    if (n > 1 && data[`s${n}_enabled`] === false) continue;
    const media = Array.isArray(data[`s${n}_media`]) ? (data[`s${n}_media`] as MediaItem[]) : [];
    screens.push({
      media,
      eyebrow: text(data[`s${n}_eyebrow`]),
      title: text(data[`s${n}_title`]),
      text: text(data[`s${n}_text`]),
      button: text(data[`s${n}_button_text`]),
      url: fieldLink(data, `s${n}_url`),
    });
  }
  return screens;
}

/* ---------- icons (inline, so they never wait for an icon font) ---------- */
const PlayIcon = () => (
  <svg className="ej-ico" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
  </svg>
);
const PauseIcon = () => (
  <svg className="ej-ico" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 5h3.2v14H7zM13.8 5H17v14h-3.2z" fill="currentColor" />
  </svg>
);
const MutedIcon = () => (
  <svg className="ej-ico" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
    <path d="M15.5 9.5l5 5m0-5l-5 5" stroke="currentColor" strokeWidth="1.5" fill="none" />
  </svg>
);
const SoundIcon = () => (
  <svg className="ej-ico" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
    <path
      d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"
      stroke="currentColor"
      strokeWidth="1.5"
      fill="none"
    />
  </svg>
);
const FullscreenIcon = () => (
  <svg className="ej-ico" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" stroke="currentColor" strokeWidth="1.5" fill="none" />
  </svg>
);

/* ---------- one screen ---------- */
function Screen({
  screen,
  index,
  first,
  imageSeconds,
  motionAllowed,
  screenRef,
  music,
}: {
  screen: ScreenData;
  index: number;
  first: boolean;
  imageSeconds: number;
  motionAllowed: boolean;
  screenRef: (el: HTMLElement | null) => void;
  /** Background music of the block: when set, the sound button controls it and videos stay muted. */
  music?: { audible: boolean; toggle: () => void };
}) {
  const { t } = useTranslation();
  const items: MediaItem[] = screen.media.length ? screen.media : [{}];
  const videos = items.map((item) => parseSlideVideo(item.video));
  const hasVideo = videos.some(Boolean);
  const many = items.length > 1;

  const rootRef = useRef<HTMLElement | null>(null);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const ytRefs = useRef<(HTMLIFrameElement | null)[]>([]);
  const [active, setActive] = useState(0);
  // The slide fading out keeps its motion going instead of snapping back.
  const [leaving, setLeaving] = useState<number | null>(null);
  const activeRef = useRef(0);
  const [visible, setVisible] = useState(false);
  const [shown, setShown] = useState(false); // text fades up when the screen comes into view
  const [near, setNear] = useState(first); // load media once the screen is close
  const [userPaused, setUserPaused] = useState(false);
  const [videoMuted, setMuted] = useState(true);
  const muted = music ? true : videoMuted;
  const [progress, setProgress] = useState(0); // 0..1 for a playing video file
  const [cycle, setCycle] = useState(0); // restarts the progress animation

  const hydrated = useHydrated();
  const paused = userPaused || !motionAllowed;
  const playing = visible && !paused;
  // What the buttons show: before hydration motion reads as "not allowed", which
  // would flash the paused look on every page load.
  const showPaused = userPaused || (hydrated && !motionAllowed);

  const setRoot = useCallback(
    (el: HTMLElement | null) => {
      rootRef.current = el;
      screenRef(el);
    },
    [screenRef]
  );

  // In view → play; close to view → start loading.
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      setShown(true);
      setNear(true);
      return;
    }
    const view = new IntersectionObserver(
      ([e]) => {
        setVisible(e.intersectionRatio >= 0.5);
        if (e.intersectionRatio >= 0.3) setShown(true);
        else if (!e.isIntersecting) setShown(false);
      },
      { threshold: [0, 0.3, 0.5, 1] }
    );
    const pre = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), {
      rootMargin: '100% 0px',
    });
    view.observe(el);
    pre.observe(el);
    return () => {
      view.disconnect();
      pre.disconnect();
    };
  }, []);

  // Only for the length of the crossfade, so a slide that comes back restarts its motion.
  useEffect(() => {
    if (leaving === null) return;
    const id = window.setTimeout(() => setLeaving(null), 1400);
    return () => window.clearTimeout(id);
  }, [leaving, cycle]);

  const go = useCallback(
    (i: number) => {
      const next = ((i % items.length) + items.length) % items.length;
      if (next !== activeRef.current) setLeaving(activeRef.current);
      activeRef.current = next;
      setActive(next);
      setProgress(0);
      setCycle((c) => c + 1);
    },
    [items.length]
  );

  // Play the active item, pause the rest, and schedule the next one.
  useEffect(() => {
    videoRefs.current.forEach((v, i) => {
      if (!v) return;
      if (i === active && playing) {
        v.muted = muted;
        v.play().catch(() => undefined);
      } else if (!v.paused) {
        v.pause();
      }
    });
    if (!playing || !many) return;
    const video = videos[active];
    const own = seconds(items[active].seconds);
    let wait: number | undefined;
    if (!video) wait = own ?? imageSeconds;
    else if (video.kind === 'youtube') wait = own ?? YOUTUBE_DEFAULT_SECONDS;
    else wait = own; // a video file moves on when it ends (onEnded)
    if (!wait) return;
    const timer = window.setTimeout(() => go(active + 1), wait * 1000);
    return () => window.clearTimeout(timer);
    // `videos`/`items` are derived from `screen`, which is stable for the block's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, playing, muted, many, imageSeconds, go, cycle, near]);

  // A new item starts from the beginning.
  useEffect(() => {
    const v = videoRefs.current[active];
    if (v) {
      try {
        v.currentTime = 0;
      } catch {
        /* not loaded yet */
      }
    }
  }, [active, cycle]);

  // Sound on YouTube embeds goes through the player API.
  useEffect(() => {
    const frame = ytRefs.current[active];
    frame?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func: muted ? 'mute' : 'unMute', args: [] }),
      '*'
    );
  }, [muted, active]);

  const toggleFullscreen = () => {
    const doc = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void };
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      (doc.exitFullscreen ?? doc.webkitExitFullscreen)?.call(doc);
      return;
    }
    const el = rootRef.current as (HTMLElement & { webkitRequestFullscreen?: () => void }) | null;
    const video = videoRefs.current[active] as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null;
    if (el?.requestFullscreen) el.requestFullscreen().catch(() => undefined);
    else if (el?.webkitRequestFullscreen) el.webkitRequestFullscreen();
    else video?.webkitEnterFullscreen?.(); // iPhone: only the video itself goes fullscreen
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
  const Title = first ? 'h2' : 'h3';
  const barSeconds = (i: number) => {
    const video = videos[i];
    const own = seconds(items[i].seconds);
    if (!video) return own ?? imageSeconds;
    if (video.kind === 'youtube') return own ?? YOUTUBE_DEFAULT_SECONDS;
    return own; // undefined → follows the video's real time
  };

  return (
    <article
      ref={setRoot}
      className={`ej-screen${showPaused ? ' is-paused' : ''}${muted && !music?.audible ? '' : ' is-unmuted'}${shown ? ' is-in' : ''}`}
      data-screen={index + 1}
      aria-label={screen.title}
    >
      <div className="ej-screen__media">
        {items.map((item, i) => {
          const video: SlideVideo | null = videos[i];
          const isActive = i === active;
          const poster = item.image ? getCdnImageUrl(item.image, { width: 1920 }) ?? item.image : undefined;
          return (
            // A settings list whose items have no id.
            // react-doctor-disable-next-line react-doctor/no-array-index-as-key
            <div
              key={i}
              className={`ej-slide${isActive ? ' is-active' : ''}${!isActive && i === leaving ? ' is-leaving' : ''}${
                item.contain ? ' ej-slide--contain' : ''
              }`}
            >
              {item.contain && poster && (
                <span className="ej-slide__backdrop" style={{ backgroundImage: `url("${poster}")` }} aria-hidden="true" />
              )}
              {item.image || !video ? (
                item.image ? (
                  <picture>
                    {item.mobile_image && (
                      <source
                        media="(max-width: 767px)"
                        srcSet={getCdnImageUrl(item.mobile_image, { width: 900 }) ?? item.mobile_image}
                      />
                    )}
                    <img
                      src={getCdnImageUrl(item.image, { width: 1280 }) ?? item.image}
                      srcSet={getCdnImageSrcSet(item.image, SLIDE_WIDTHS)}
                      sizes="100vw"
                      alt={screen.title ?? ''}
                      loading={first && i === 0 ? 'eager' : 'lazy'}
                      fetchPriority={first && i === 0 ? 'high' : undefined}
                      decoding="async"
                    />
                  </picture>
                ) : (
                  <Placeholder size="1920 × 1080" />
                )
              ) : null}

              {video?.kind === 'file' && (
                <video
                  ref={(el) => {
                    videoRefs.current[i] = el;
                  }}
                  className="ej-slide__video"
                  src={near ? video.src : undefined}
                  poster={poster}
                  muted
                  playsInline
                  loop={!many}
                  preload={near ? 'auto' : 'none'}
                  onEnded={() => many && go(i + 1)}
                  onTimeUpdate={(e) => {
                    if (!isActive) return;
                    const v = e.currentTarget;
                    if (v.duration) setProgress(v.currentTime / v.duration);
                  }}
                />
              )}

              {video?.kind === 'youtube' && near && isActive && playing && (
                <div className="ej-slide__yt">
                  <iframe
                    ref={(el) => {
                      ytRefs.current[i] = el;
                    }}
                    src={youtubeEmbedUrl(video.id, origin)}
                    title={screen.title ?? 'video'}
                    allow="autoplay; encrypted-media; fullscreen"
                    tabIndex={-1}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="ej-screen__content">
        {screen.eyebrow && <span className="ej-eyebrow ej-eyebrow--light">{screen.eyebrow}</span>}
        {screen.title && <Title className="ej-screen__title">{screen.title}</Title>}
        {screen.text && <p className="ej-screen__text">{screen.text}</p>}
        <EjButton label={screen.button} to={screen.url} light large />
      </div>

      {(hasVideo || many || music) && (
        <div className="ej-screen__controls">
          <button
            type="button"
            className="ej-ctrl"
            aria-label={t('blocks.ej.play_pause', 'Play / pause')}
            aria-pressed={showPaused}
            onClick={() => setUserPaused((p) => !p)}
          >
            {showPaused ? <PlayIcon /> : <PauseIcon />}
          </button>

          {many && (
            <div className="ej-screen__progress">
              {items.map((_, i) => {
                const secs = barSeconds(i);
                const state = i < active ? ' is-done' : i === active ? ' is-active' : '';
                return (
                  <button
                    // react-doctor-disable-next-line react-doctor/no-array-index-as-key
                    key={i}
                    type="button"
                    className={`ej-progress${state}`}
                    aria-label={`${t('blocks.ej.item', 'Item')} ${i + 1}`}
                    aria-current={i === active || undefined}
                    onClick={() => go(i)}
                  >
                    {i === active && secs ? (
                      <span
                        key={cycle}
                        className="ej-progress__fill is-timed"
                        style={{
                          animationDuration: `${secs}s`,
                          animationPlayState: playing ? 'running' : 'paused',
                        }}
                      />
                    ) : (
                      <span
                        className="ej-progress__fill"
                        style={{ transform: `scaleX(${i < active ? 1 : i === active ? progress : 0})` }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {(hasVideo || music) && (
            <div className="ej-screen__controls-end">
              {music ? (
                <button
                  type="button"
                  className={`ej-ctrl ej-ctrl--music${music.audible ? ' is-on' : ''}`}
                  aria-label={t('blocks.ej.music', 'Music')}
                  aria-pressed={music.audible}
                  onClick={music.toggle}
                >
                  {music.audible ? <SoundIcon /> : <MutedIcon />}
                </button>
              ) : (
                <button
                  type="button"
                  className="ej-ctrl"
                  aria-label={t('blocks.ej.sound', 'Sound')}
                  aria-pressed={!muted}
                  onClick={() => setMuted((m) => !m)}
                >
                  {muted ? <MutedIcon /> : <SoundIcon />}
                </button>
              )}
              {hasVideo && (
                <button
                  type="button"
                  className="ej-ctrl"
                  aria-label={t('blocks.ej.fullscreen', 'Fullscreen')}
                  onClick={toggleFullscreen}
                >
                  <FullscreenIcon />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}


/* ---------- the block ---------- */
export const EjShowcase = memo(function EjShowcase({ data, screens: givenScreens }: EjShowcaseProps) {
  const { t } = useTranslation();
  const motionAllowed = useMotionAllowed();
  const screens = givenScreens ?? screensFrom(data);
  const imageSeconds = seconds(data.image_seconds) ?? 6;
  // Same test as the block wrapper in router.tsx (`s-block--ej-first`): Salla may send the
  // first block's position as 0, null, undefined or an empty string.
  const isFirstBlock = !data.position || Number(data.position) === 0;
  const headerOver = isFirstBlock && data.header_over !== false;
  const whiteLogo = data.white_logo !== false;
  const showDots = data.show_dots !== false && screens.length > 1;

  // Transparent header on top of the first screen (styles: luxury.scss `body.ej-header-over`).
  useDocumentClass({
    body: {
      class: headerOver ? ['ej-header-over', ...(whiteLogo ? ['ej-header-over--white-logo'] : [])] : [],
    },
  });

  const screenEls = useRef<(HTMLElement | null)[]>([]);
  const [current, setCurrent] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const musicUrl = text(data.music_url);
  const musicVolume = Math.min(1, Math.max(0.05, (seconds(data.music_volume) ?? 45) / 100));
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = rootRef.current;
    if (!musicUrl || !el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting && e.intersectionRatio > 0.12), {
      threshold: [0, 0.12, 0.5],
    });
    io.observe(el);
    return () => io.disconnect();
  }, [musicUrl]);
  const music = useEjMusic(musicUrl, musicVolume, inView);

  // The header stays clear (transparent) while any screen of the showcase is
  // under it, even after it pins on scroll; it turns solid once the showcase ends.
  useEffect(() => {
    const root = rootRef.current;
    if (!headerOver || !root) return;
    const body = document.body;
    let frame = 0;
    const check = () => {
      frame = 0;
      const bar = document.querySelector('.site-header__bar');
      const barBottom = bar ? bar.getBoundingClientRect().bottom : 72;
      body.classList.toggle('ej-header-clear', root.getBoundingClientRect().bottom > barBottom + 1);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    check();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
      body.classList.remove('ej-header-clear');
    };
  }, [headerOver]);

  // Reference-style transition: while the page scrolls, each screen's media moves
  // at about a quarter of the scroll speed, so the next screen slides over it like
  // a curtain; the outgoing screen dims a little and its text drifts slightly.
  const [live, setLive] = useState(false);
  useEffect(() => {
    setLive(true);
    if (!motionAllowed) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const vh = window.innerHeight;
      screenEls.current.forEach((el) => {
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (r.bottom < -vh * 0.25 || r.top > vh * 1.25) return;
        el.style.setProperty('--ej-p', r.top.toFixed(1));
        el.style.setProperty('--ej-out', Math.min(1, Math.max(0, -r.top / r.height)).toFixed(3));
      });
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
      screenEls.current.forEach((el) => {
        el?.style.removeProperty('--ej-p');
        el?.style.removeProperty('--ej-out');
      });
    };
  }, [motionAllowed, screens.length]);

  useEffect(() => {
    if (!showDots || typeof IntersectionObserver === 'undefined') return;
    const spy = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          const i = screenEls.current.indexOf(e.target as HTMLElement);
          if (i >= 0) setCurrent(i);
        });
      },
      { rootMargin: '-50% 0px -50% 0px' }
    );
    screenEls.current.forEach((el) => el && spy.observe(el));
    return () => spy.disconnect();
  }, [showDots, screens.length]);

  return (
    <div
      ref={rootRef}
      className={`ej-showcase${headerOver ? ' ej-showcase--header-over' : ''}${live && motionAllowed ? ' is-live' : ''}`}
    >
      {showDots && (
        <div className="ej-showcase__dots-sticky">
          <nav className="ej-showcase__dots" aria-label={t('blocks.ej.screens', 'Showcase screens')}>
            {screens.map((s, i) => (
              <button
                // react-doctor-disable-next-line react-doctor/no-array-index-as-key
                key={i}
                type="button"
                className={`ej-dot${i === current ? ' is-active' : ''}`}
                aria-label={s.title ?? `${t('blocks.ej.screen', 'Screen')} ${i + 1}`}
                aria-current={i === current || undefined}
                onClick={() =>
                  screenEls.current[i]?.scrollIntoView({
                    behavior: motionAllowed ? 'smooth' : 'auto',
                    block: 'start',
                  })
                }
              />
            ))}
          </nav>
        </div>
      )}

      {music.element}
      {screens.map((screen, i) => (
        <Screen
          // react-doctor-disable-next-line react-doctor/no-array-index-as-key
          key={i}
          screen={screen}
          index={i}
          first={isFirstBlock && i === 0}
          imageSeconds={imageSeconds}
          motionAllowed={motionAllowed}
          screenRef={(el) => {
            screenEls.current[i] = el;
          }}
          music={music.controls}
        />
      ))}
    </div>
  );
});
