import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, act } from '@testing-library/react';

const documentClass = vi.fn();

vi.mock('@salla.sa/twilight-theme-engine/common', () => ({
  Link: ({ to, children, className }: { to: string; children?: React.ReactNode; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));
vi.mock('@salla.sa/twilight-theme-engine/i18n', () => ({
  useTranslation: () => ({ t: (_k: string, fb?: string) => fb ?? _k }),
}));
vi.mock('@salla.sa/twilight-theme-engine/hooks/useDocumentClass', () => ({
  useDocumentClass: (d: unknown) => documentClass(d),
}));
vi.mock('@salla.sa/twilight-theme-engine/utils/cdn-image', () => ({
  getCdnImageUrl: (src?: string) => src,
  getCdnImageSrcSet: () => undefined,
}));
// Motion allowed, so the showcase plays.
vi.mock('../../../app/hooks/useMotionAllowed', () => ({ useMotionAllowed: () => true }));

import { EjShowcase } from '../../../app/components/home/ej/EjShowcase';
import { EjCollections, EjHero, EjSplit } from '../../../app/components/home/ej/EjBlocks';

describe('EjShowcase', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    documentClass.mockClear();
    // jsdom has no IntersectionObserver: the component then treats every screen as in view.
    // @ts-expect-error test override
    delete window.IntersectionObserver;
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const data = {
    s1_media: [
      { image: 'a.jpg' },
      { image: 'b.jpg', video: 'https://cdn.example.com/clip.mp4' },
      { image: 'c.jpg', video: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
    ],
    s1_title: 'Ehab Jasser',
    s1_button_text: 'Discover',
    s1_url: '/collections',
    s2_media: [{ image: 'd.jpg' }],
    s2_title: 'Two',
    s3_enabled: false,
    image_seconds: 2,
    position: 0,
  };

  it('plays background music and lets the sound button mute it', async () => {
    window.localStorage.removeItem('ej-music');
    const { container, getAllByRole } = render(<EjShowcase data={{ ...data, music_url: 'https://cdn.example.com/music.mp3', music_volume: 40 }} />);
    const audio = container.querySelector('audio.ej-showcase__music') as HTMLAudioElement;
    expect(audio).not.toBeNull();
    expect(audio.getAttribute('src')).toBe('https://cdn.example.com/music.mp3');
    expect(audio.loop).toBe(true);
    await act(async () => {
      await Promise.resolve();
    });
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
    const btn = getAllByRole('button', { name: 'Music' })[0];
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    await act(async () => {
      fireEvent.click(btn);
      await Promise.resolve();
    });
    expect(window.localStorage.getItem('ej-music')).toBe('off');
    expect(getAllByRole('button', { name: 'Music' })[0].getAttribute('aria-pressed')).toBe('false');
  });

  it('has no music player without a music link', () => {
    const { container, queryByRole } = render(<EjShowcase data={data} />);
    expect(container.querySelector('audio')).toBeNull();
    expect(queryByRole('button', { name: 'Music' })).toBeNull();
  });

  it('turns on the scroll transition and shows each screen\'s text', () => {
    const { container } = render(<EjShowcase data={data} />);
    const root = container.querySelector('.ej-showcase')!;
    expect(root.classList.contains('is-live')).toBe(true);
    const screens = container.querySelectorAll('.ej-screen');
    screens.forEach((el) => expect(el.classList.contains('is-in')).toBe(true));
    // scroll position is written as CSS variables the styles move the media with
    act(() => {
      window.dispatchEvent(new Event('scroll'));
      vi.runOnlyPendingTimers();
    });
    expect((screens[0] as HTMLElement).style.getPropertyValue('--ej-p')).not.toBe('');
  });


  it('renders the enabled screens, their text and side dots', () => {
    const { container, getByText } = render(<EjShowcase data={data} />);
    expect(container.querySelectorAll('.ej-screen').length).toBe(2);
    expect(container.querySelectorAll('.ej-dot').length).toBe(2);
    expect(getByText('Ehab Jasser').tagName).toBe('H2');
    expect(getByText('Discover').getAttribute('href')).toBe('/collections');
  });

  it('puts a video file in a <video> and leaves YouTube for when it plays', () => {
    const { container } = render(<EjShowcase data={data} />);
    const video = container.querySelector('video');
    expect(video?.getAttribute('src')).toBe('https://cdn.example.com/clip.mp4');
    expect(video?.hasAttribute('loop')).toBe(false); // more than one item: moves on at the end
    expect(container.querySelector('.ej-slide__yt')).toBeNull(); // YouTube slide not active yet
  });

  it('moves from a photo to the next item after image_seconds, and to the next on video end', () => {
    const { container } = render(<EjShowcase data={data} />);
    const first = container.querySelector('.ej-screen')!;
    const active = () =>
      Array.from(first.querySelectorAll('.ej-slide')).findIndex((s) => s.classList.contains('is-active'));
    expect(active()).toBe(0);
    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(active()).toBe(1);
    act(() => {
      fireEvent.ended(first.querySelector('video')!);
    });
    expect(active()).toBe(2);
    expect(first.querySelector('.ej-slide__yt iframe')?.getAttribute('src')).toContain('dQw4w9WgXcQ');
  });

  it('pauses and resumes from the control', () => {
    const { container } = render(<EjShowcase data={data} />);
    const first = container.querySelector('.ej-screen')!;
    const pause = first.querySelector('.ej-screen__controls .ej-ctrl')!;
    fireEvent.click(pause);
    expect(first.classList.contains('is-paused')).toBe(true);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    // Still on the first item while paused.
    expect(first.querySelectorAll('.ej-slide')[0].classList.contains('is-active')).toBe(true);
    fireEvent.click(pause);
    expect(first.classList.contains('is-paused')).toBe(false);
  });

  it('asks for the transparent header only when it is the first block', () => {
    render(<EjShowcase data={data} />);
    expect(documentClass).toHaveBeenLastCalledWith({
      body: { class: ['ej-header-over', 'ej-header-over--white-logo'] },
    });
    render(<EjShowcase data={{ ...data, position: 3 }} />);
    expect(documentClass).toHaveBeenLastCalledWith({ body: { class: [] } });
  });

  it('treats an empty or missing position as the first block, as Salla can send either', () => {
    for (const position of ['', null, undefined]) {
      render(<EjShowcase data={{ ...data, position: position as unknown as number }} />);
      expect(documentClass).toHaveBeenLastCalledWith({
        body: { class: ['ej-header-over', 'ej-header-over--white-logo'] },
      });
    }
  });

  it('shows portrait media whole on wide screens when asked, over a blurred copy', () => {
    const { container } = render(
      <EjShowcase data={{ s1_media: [{ image: 'p.jpg', contain: true }, { image: 'q.jpg' }], s2_enabled: false, s3_enabled: false }} />
    );
    const slides = container.querySelectorAll('.ej-slide');
    expect(slides[0].classList.contains('ej-slide--contain')).toBe(true);
    expect((slides[0].querySelector('.ej-slide__backdrop') as HTMLElement).style.backgroundImage).toContain('p.jpg');
    expect(slides[1].classList.contains('ej-slide--contain')).toBe(false);
    expect(slides[1].querySelector('.ej-slide__backdrop')).toBeNull();
  });

  it('shows a sized placeholder when a screen has no media', () => {
    const { container } = render(<EjShowcase data={{ s1_title: 'Empty', s2_enabled: false, s3_enabled: false }} />);
    expect(container.querySelector('.ej-ph')?.getAttribute('data-size')).toBe('1920 × 1080');
    expect(container.querySelector('.ej-screen__controls')).toBeNull();
  });
});

describe('Ehab Jasser blocks', () => {
  it('EjHero renders title and button', () => {
    const { getByText } = render(
      <EjHero data={{ title: 'Hello', button_text: 'Go', url: '/x', boxed: true }} />
    );
    expect(getByText('Hello')).toBeTruthy();
    expect(getByText('Go').getAttribute('href')).toBe('/x');
  });

  it('EjCollections renders one tile per item and picks the column count', () => {
    const { container } = render(
      <EjCollections
        data={{ title: 'C', items: [{ title: 'A', url: '/a' }, { title: 'B', url__type: 'offers_link' }] }}
      />
    );
    expect(container.querySelectorAll('.ej-tile').length).toBe(2);
    expect(container.querySelector('.ej-collections__grid--2')).toBeTruthy();
    expect(container.querySelectorAll('.ej-tile')[1].getAttribute('href')).toBe('/offers');
  });

  it('EjSplit flips sides', () => {
    const { container } = render(<EjSplit data={{ title: 'S', image_end: true }} />);
    expect(container.querySelector('.ej-split--reverse')).toBeTruthy();
  });
});
