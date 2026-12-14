import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useDocumentClass } from '@salla.sa/twilight-theme-engine/hooks/useDocumentClass';
import { useTranslation } from '@salla.sa/twilight-theme-engine/i18n';
import { getCdnImageSrcSet, getCdnImageUrl } from '@salla.sa/twilight-theme-engine/utils/cdn-image';
import { parseSlideVideo, youtubeEmbedUrl, type SlideVideo } from '../../../lib/slideVideo';
import { useMotionAllowed } from '../../../hooks/useMotionAllowed';
import { useHydrated } from '../../../hooks/useHydrated';
import { EjButton, Placeholder, fieldLink, text } from './shared';

/**
 * Ehab Jasser — Showcase (`home.ej-showcase`).
 *
 * Three full-screen screens stacked one under the other, like the reference site.
 * Each screen holds several photos and videos that play one after another
 * (crossfade): a photo stays `image_seconds` (or its own `seconds`), a video file
 * plays to its end, a YouTube video stays `seconds` (20 by default). Only the
 * screen in view plays; the others pause, so phones don't download every video.
 * Controls: big play/pause, pause, sound, fullscreen, one progress bar per item,
 * and side dots that stay in view while the three screens scroll by.
 */

const SLIDE_WIDTHS = [640, 828, 1080, 1280, 1920] as const;
const YOUTUBE_DEFAULT_SECONDS = 20;

interface MediaItem {
  image?: string;
  mobile_image?: string;
  video?: string;
  seconds?: number | string;
}

interface ScreenData {
  media: MediaItem[];
  eyebrow?: string;
  title?: string;
  text?: string;
  button?: string;
  url?: string;
}

export interface EjShowcaseProps {
  data: {
    image_seconds?: number | string;
    header_over?: boolean;
    white_logo?: boolean;
    show_dots?: boolean;
    position?: number;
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
}: {
  screen: ScreenData;
  index: number;
  first: boolean;
  imageSeconds: number;
  motionAllowed: boolean;
  screenRef: (el: HTMLElement | null) => void;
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
  const [visible, setVisible] = useState(false);
  const [near, setNear] = useState(first); // load media once the screen is close
  const [userPaused, setUserPaused] = useState(false);
  const [muted, setMuted] = useState(true);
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
      setNear(true);
      return;
    }
    const view = new IntersectionObserver(([e]) => setVisible(e.intersectionRatio >= 0.5), {
      threshold: [0, 0.5, 1],
    });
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

  const go = useCallback(
    (i: number) => {
      setActive(((i % items.length) + items.length) % items.length);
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
      className={`ej-screen${showPaused ? ' is-paused' : ''}${muted ? '' : ' is-unmuted'}`}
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
            <div key={i} className={`ej-slide${isActive ? ' is-active' : ''}`}>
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

      {hasVideo && (
        <button
          type="button"
          className="ej-screen__bigplay"
          aria-label={t('blocks.ej.play_pause', 'Play / pause')}
          onClick={() => setUserPaused((p) => !p)}
        >
          {showPaused ? <PlayIcon /> : <PauseIcon />}
        </button>
      )}

      {(hasVideo || many) && (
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

          {hasVideo && (
            <div className="ej-screen__controls-end">
              <button
                type="button"
                className="ej-ctrl"
                aria-label={t('blocks.ej.sound', 'Sound')}
                aria-pressed={!muted}
                onClick={() => setMuted((m) => !m)}
              >
                {muted ? <MutedIcon /> : <SoundIcon />}
              </button>
              <button
                type="button"
                className="ej-ctrl"
                aria-label={t('blocks.ej.fullscreen', 'Fullscreen')}
                onClick={toggleFullscreen}
              >
                <FullscreenIcon />
              </button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

/* ---------- the block ---------- */
export const EjShowcase = memo(function EjShowcase({ data }: EjShowcaseProps) {
  const { t } = useTranslation();
  const motionAllowed = useMotionAllowed();
  const screens = screensFrom(data);
  const imageSeconds = seconds(data.image_seconds) ?? 6;
  const isFirstBlock = (data.position ?? 0) === 0;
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
    <div className={`ej-showcase${headerOver ? ' ej-showcase--header-over' : ''}`}>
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
        />
      ))}
    </div>
  );
});
