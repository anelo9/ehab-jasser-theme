/**
 * Ehab Jasser — Showcase
 * - Several photos / videos per screen, played one after another (crossfade)
 * - Videos play muted, the next item starts when a video ends
 * - Only the screen in view plays; others pause (saves data on phones)
 * - Play/pause, sound, fullscreen, progress bars, side dots
 * - Optional transparent header over the first screen
 */
const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function youtubeId(url) {
  const m = String(url).match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
  return m ? m[1] : null;
}

class Screen {
  constructor(el, imageSeconds) {
    this.el = el;
    this.slides = [...el.querySelectorAll('.ej-slide')];
    this.bars = [...el.querySelectorAll('.ej-progress')];
    this.imageSeconds = imageSeconds;
    this.index = 0;
    this.timer = null;
    this.visible = false;
    this.paused = reduceMotion;
    this.muted = true;
    this.loaded = false;
    this.hasVideo = this.slides.some(s => s.dataset.type !== 'image');

    const many = this.slides.length > 1;
    if (this.hasVideo || many) {
      el.querySelector('.ej-screen__controls').hidden = false;
      if (this.hasVideo) el.querySelector('.ej-screen__bigplay').hidden = false;
    }
    if (!this.hasVideo) el.querySelectorAll('[data-needs-video]').forEach(b => b.hidden = true);
    el.classList.toggle('is-paused', this.paused);

    el.addEventListener('click', e => {
      const btn = e.target.closest('[data-action],[data-go]');
      if (!btn) return;
      if (btn.dataset.go !== undefined) return this.go(+btn.dataset.go, true);
      ({ toggle: () => this.toggle(), mute: () => this.toggleMute(), fullscreen: () => this.fullscreen() })[btn.dataset.action]?.();
    });

    this.slides.forEach(slide => {
      const v = slide.querySelector('video');
      if (v) v.addEventListener('ended', () => this.slides.length > 1 && this.next());
    });
  }

  load() {
    if (this.loaded) return;
    this.loaded = true;
    this.slides.forEach(slide => {
      const v = slide.querySelector('video[data-src]');
      if (v) { v.src = v.dataset.src; v.preload = 'auto'; }
    });
  }

  current() { return this.slides[this.index]; }

  ytFrame(slide, create) {
    const box = slide.querySelector('[data-youtube]');
    if (!box) return null;
    let frame = box.querySelector('iframe');
    if (!frame && create) {
      const id = youtubeId(box.dataset.youtube);
      if (!id) return null;
      frame = document.createElement('iframe');
      frame.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&controls=0&loop=1&playlist=${id}&playsinline=1&rel=0&modestbranding=1&enablejsapi=1`;
      frame.allow = 'autoplay; encrypted-media; fullscreen';
      frame.title = 'video';
      frame.addEventListener('load', () => slide.classList.add('is-ready'));
      box.appendChild(frame);
    }
    return frame;
  }

  ytCommand(slide, func) {
    const f = this.ytFrame(slide, false);
    if (f && f.contentWindow) f.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: [] }), '*');
  }

  play() {
    clearTimeout(this.timer);
    const slide = this.current();
    const type = slide.dataset.type;
    const seconds = parseFloat(slide.dataset.seconds) || 0;
    const many = this.slides.length > 1;

    if (type === 'video') {
      const v = slide.querySelector('video');
      v.muted = this.muted;
      const p = v.play();
      if (p && p.catch) p.catch(() => {});
      if (many && seconds) this.timer = setTimeout(() => this.next(), seconds * 1000);
    } else if (type === 'youtube') {
      if (!this.ytFrame(slide, false)) this.ytFrame(slide, true);
      else this.ytCommand(slide, 'playVideo');
      this.ytCommand(slide, this.muted ? 'mute' : 'unMute');
      if (many) this.timer = setTimeout(() => this.next(), (seconds || 20) * 1000);
    } else if (many) {
      this.timer = setTimeout(() => this.next(), (seconds || this.imageSeconds) * 1000);
    }
    this.animateBar(type === 'video' && !seconds ? null : (seconds || (type === 'youtube' ? 20 : this.imageSeconds)));
  }

  stop() {
    clearTimeout(this.timer);
    this.slides.forEach(slide => {
      const v = slide.querySelector('video');
      if (v && !v.paused) v.pause();
      if (slide.dataset.type === 'youtube') this.ytCommand(slide, 'pauseVideo');
    });
    this.bars.forEach(b => b.classList.add('is-held'));
  }

  animateBar(seconds) {
    this.bars.forEach((b, i) => {
      b.classList.toggle('is-active', i === this.index);
      b.classList.toggle('is-done', i < this.index);
      b.classList.remove('is-held');
      const fill = b.querySelector('span');
      fill.style.transition = 'none';
      fill.style.transform = i < this.index ? 'scaleX(1)' : 'scaleX(0)';
    });
    const bar = this.bars[this.index];
    if (!bar) return;
    const fill = bar.querySelector('span');
    const v = this.current().querySelector('video');
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (seconds) {
        fill.style.transition = `transform ${seconds}s linear`;
        fill.style.transform = 'scaleX(1)';
      } else if (v) {
        // follow the real video time
        const tick = () => {
          if (this.current().querySelector('video') !== v) return;
          if (v.duration) fill.style.transform = `scaleX(${Math.min(1, v.currentTime / v.duration)})`;
          if (!v.paused && !v.ended) requestAnimationFrame(tick);
        };
        v.addEventListener('playing', tick, { once: true });
        tick();
      }
    }));
  }

  go(i, user) {
    const n = this.slides.length;
    i = ((i % n) + n) % n;
    if (i === this.index && !user) return;
    this.stop();
    const prevSlide = this.current();
    const prevVideo = prevSlide.querySelector('video');
    this.index = i;
    this.slides.forEach((s, k) => s.classList.toggle('is-active', k === i));
    const v = this.current().querySelector('video');
    if (v) { try { v.currentTime = 0; } catch (e) {} }
    if (prevVideo && prevVideo !== v) setTimeout(() => { try { prevVideo.currentTime = 0; } catch (e) {} }, 900);
    if (this.visible && !this.paused) this.play();
    else this.animateBar(0);
  }

  next() { this.go(this.index + 1); }

  setVisible(on) {
    this.visible = on;
    if (on) { this.load(); if (!this.paused) this.play(); }
    else this.stop();
  }

  toggle() {
    this.paused = !this.paused;
    this.el.classList.toggle('is-paused', this.paused);
    if (this.paused) this.stop(); else if (this.visible) this.play();
  }

  toggleMute() {
    this.muted = !this.muted;
    this.el.classList.toggle('is-unmuted', !this.muted);
    const slide = this.current();
    const v = slide.querySelector('video');
    if (v) v.muted = this.muted;
    if (slide.dataset.type === 'youtube') this.ytCommand(slide, this.muted ? 'mute' : 'unMute');
  }

  fullscreen() {
    const doc = document;
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc);
      return;
    }
    const v = this.current().querySelector('video');
    // iPhone only allows fullscreen on the video element itself
    if (v && v.webkitEnterFullscreen && !this.el.requestFullscreen) return v.webkitEnterFullscreen();
    const req = this.el.requestFullscreen || this.el.webkitRequestFullscreen;
    if (req) req.call(this.el);
    else if (v && v.webkitEnterFullscreen) v.webkitEnterFullscreen();
  }
}

function initShowcase(section) {
  if (section.dataset.ready) return;
  section.dataset.ready = '1';
  const imageSeconds = parseFloat(section.dataset.imageSeconds) || 6;
  const screens = [...section.querySelectorAll('.ej-screen')].map(el => new Screen(el, imageSeconds));

  // Load media a little before a screen comes into view
  const preload = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { screens.find(s => s.el === e.target)?.load(); preload.unobserve(e.target); }
  }), { rootMargin: '100% 0px' });

  // Play only the screen that is mostly in view
  const play = new IntersectionObserver(entries => entries.forEach(e => {
    screens.find(s => s.el === e.target)?.setVisible(e.intersectionRatio >= 0.5);
  }), { threshold: [0, 0.5, 1] });

  screens.forEach(s => { preload.observe(s.el); play.observe(s.el); });

  // Side dots
  const dotsNav = section.querySelector('.ej-showcase__dots');
  if (dotsNav && screens.length > 1) {
    const dots = screens.map((s, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ej-dot' + (i === 0 ? ' is-active' : '');
      b.setAttribute('aria-label', (document.dir === 'rtl' ? 'الشاشة ' : 'Screen ') + (i + 1));
      b.addEventListener('click', () => s.el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' }));
      dotsNav.appendChild(b);
      return b;
    });
    const spy = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) {
        const i = screens.findIndex(s => s.el === e.target);
        dots.forEach((d, k) => { d.classList.toggle('is-active', k === i); d.toggleAttribute('aria-current', k === i); });
      }
    }), { rootMargin: '-50% 0px -50% 0px' });
    screens.forEach(s => spy.observe(s.el));
  } else if (dotsNav) {
    dotsNav.parentElement.remove();
  }

  // Transparent header over the first screen
  if (section.classList.contains('ej-showcase--header-over')) {
    document.body.classList.add('ej-header-over');
    if (section.classList.contains('ej-showcase--white-logo')) document.body.classList.add('ej-header-over--white-logo');
    const first = screens[0]?.el;
    if (first) {
      const solid = new IntersectionObserver(([e]) => {
        document.body.classList.toggle('ej-header-solid', !e.isIntersecting);
      }, { rootMargin: '-90px 0px 0px 0px' });
      solid.observe(first);
    }
  }
}

export default function initShowcases() {
  document.querySelectorAll('.ej-showcase').forEach(initShowcase);
}
