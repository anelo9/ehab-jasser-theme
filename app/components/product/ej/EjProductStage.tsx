import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { useTranslation } from '@salla.sa/twilight-theme-engine/i18n';
import { useTwilight } from '@salla.sa/twilight-theme-engine/providers';
import { useDocumentClass } from '@salla.sa/twilight-theme-engine/hooks/useDocumentClass';
import { getActiveCurrency } from '@salla.sa/twilight-theme-engine/api/client';
import type { Product } from '@salla.sa/twilight-theme-engine/types';
import { PriceAmount } from '../PriceAmount';
import { useEjMusic } from '../../home/ej/useEjMusic';
import { notesFromTags, type StageNote } from './noteMatch';
import { noteArt } from './noteArt';
import type { BottleData } from './bottle';
import type { EjStage3DProps } from './EjStage3D';

/**
 * Ehab Jasser — 3D product stage, shown at the top of a product page.
 *
 * Turns on for a product that has a transparent PNG among its images (the bottle
 * photo). The product's tags that name fragrance notes ("برغموت", "ورد", …)
 * become realistic 3D objects orbiting the bottle; tapping the bottle unscrews
 * its cap. Name, subtitle and price come from the product; the buttons scroll to
 * the theme's own add-to-cart form, so buying works exactly as on any product.
 * The 3D part (three.js) loads only here, after the page is interactive; without
 * WebGL the photo is shown instead.
 */

const Stage3D = lazy(() => import('./EjStage3D')) as unknown as ComponentType<EjStage3DProps>;

/** Every PNG among the product's images, main image first, without repeats. */
export function stagePhotos(product: Pick<Product, 'image' | 'images'>): string[] {
  const list = [product.image, ...(product.images ?? [])].filter(Boolean);
  const isPng = (u?: string) => !!u && /\.png(\?|$|#)/i.test(u.split('/').pop() || '');
  const urls = list.filter((i) => i && i.type !== 'video' && isPng(i.url)).map((i) => i!.url as string);
  return [...new Set(urls)];
}

/**
 * Images that may hold the cut-out bottle: every PNG, plus WebP images — Salla now
 * saves new uploads as WebP, so a transparent bottle uploaded today arrives as .webp.
 * Main image first, without repeats. Only a really transparent one is used from here;
 * the stage itself still turns on only for a product with a PNG (see stagePhotos).
 */
export function stageCandidates(product: Pick<Product, 'image' | 'images'>): string[] {
  const list = [product.image, ...(product.images ?? [])].filter(Boolean);
  const ok = (u?: string) => !!u && /\.(png|webp)(\?|$|#)/i.test(u.split('/').pop() || '');
  const urls = list.filter((i) => i && i.type !== 'video' && ok(i.url)).map((i) => i!.url as string);
  return [...new Set(urls)];
}

/** The first PNG among the product's images (main image first). */
export function stagePhoto(product: Pick<Product, 'image' | 'images'>): string | undefined {
  return stagePhotos(product)[0];
}

/**
 * Whether the merchant's list allows the stage on this product. The list holds product
 * numbers or names, separated by commas (Arabic or Latin); a name matches when the
 * product's name contains it. An empty list allows every product.
 */
export function stageAllowed(product: Pick<Product, 'id' | 'name'>, list?: string | null): boolean {
  const items = (list ?? '')
    .split(/[,،\n]/)
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  if (!items.length) return true;
  const id = String(product.id ?? '').toLowerCase();
  const name = String(product.name ?? '').toLowerCase();
  return items.some((x) => x === id || x === `p${id}` || (!!name && name.includes(x)));
}

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

interface ThemeStageSettings {
  ej_stage_enabled?: boolean;
  ej_stage_products?: string | null;
  ej_music_url?: string;
  ej_music_volume?: number | string;
}

export function EjProductStage({ product }: { product: Product }) {
  const { t } = useTranslation();
  const { theme } = useTwilight();
  const settings = (theme?.settings ?? {}) as ThemeStageSettings;
  const photos = stagePhotos(product);
  const photosKey = photos.join('|');
  const candidatesKey = stageCandidates(product).join('|');
  const [chosen, setChosen] = useState<string | null>(null);
  const photo = chosen ?? photos[0];
  const enabled = settings.ej_stage_enabled !== false && stageAllowed(product, settings.ej_stage_products) && !!photo;
  const notes: StageNote[] = useMemo(() => notesFromTags((product.tags ?? []).map((x) => x.name)), [product.tags]);

  const rootRef = useRef<HTMLElement>(null);
  const [bottle, setBottle] = useState<BottleData | null>(null);
  const [three, setThree] = useState(false);
  const [hl, setHl] = useState<string | null>(null);

  // Transparent header with a white logo over the dark stage, like the home showcase.
  useDocumentClass({ body: { class: enabled ? ['ej-header-over', 'ej-header-over--white-logo'] : [] } });
  useEffect(() => {
    const root = rootRef.current;
    if (!enabled || !root) return;
    let frame = 0;
    const check = () => {
      frame = 0;
      const bar = document.querySelector('.site-header__bar');
      const barBottom = bar ? bar.getBoundingClientRect().bottom : 72;
      document.body.classList.toggle('ej-header-clear', root.getBoundingClientRect().bottom > barBottom + 1);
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
      document.body.classList.remove('ej-header-clear');
    };
  }, [enabled]);

  // Prepare the bottle (cap detection) and decide whether 3D can run. Product photos are
  // often PNGs on a white background: use the first PNG or WebP that is really cut out,
  // and only fall back to the first PNG when none is.
  useEffect(() => {
    const list = photosKey ? photosKey.split('|') : [];
    const tries = candidatesKey ? candidatesKey.split('|') : list;
    if (!enabled || !list.length) return;
    let alive = true;
    if (!hasWebGL()) return;
    (async () => {
      const { loadBottle } = await import('./bottle');
      for (const url of tries) {
        try {
          const b = await loadBottle(url, 900, { requireTransparent: true });
          if (!alive) return;
          setChosen(url);
          setBottle(b);
          setThree(true);
          return;
        } catch {
          /* white background or unreadable: try the next one */
        }
      }
      const b = await loadBottle(list[0]);
      if (!alive) return;
      setChosen(list[0]);
      setBottle(b);
      setThree(true);
    })().catch(() => undefined); // stays on the still photo
    return () => {
      alive = false;
    };
  }, [enabled, photosKey, candidatesKey]);

  const volume = Math.min(1, Math.max(0.05, (Number(settings.ej_music_volume) || 45) / 100));
  const music = useEjMusic(enabled ? settings.ej_music_url || undefined : undefined, volume, true);

  if (!enabled || !photo) return null;

  const currency = getActiveCurrency(product.currency);
  const price = product.is_on_sale ? product.sale_price : (product as { starting_price?: number }).starting_price ?? product.price;
  const toForm = () =>
    document.getElementById(`product-${product.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const accent = bottle?.accent ?? '#d9a441';
  const label = (id: string) => notes.find((n) => n.id === id)?.label ?? id;

  return (
    <section ref={rootRef} className="ej-stage" style={{ ['--acc' as string]: accent }} aria-label={product.name}>
      <div className="ej-stage__beam" aria-hidden="true" />
      {three && bottle ? (
        <Suspense fallback={<img className="ej-stage__still" src={photo} alt="" />}>
          <Stage3D
            bottle={bottle}
            notes={notes}
            accent={accent}
            hl={hl}
            text={{
              open: t('blocks.ej.stage_open', 'Tap the bottle to open the cap'),
              close: t('blocks.ej.stage_close', 'Tap to close the cap'),
              scene: t('blocks.ej.stage_scene', '3D scene of the fragrance and its notes'),
            }}
          />
        </Suspense>
      ) : (
        <img className="ej-stage__still" src={photo} alt={product.name} />
      )}

      <div className="ej-stage__text container">
        <div className="ej-stage__main">
          {product.subtitle && <span className="ej-stage__eyebrow">{product.subtitle}</span>}
          <h2 className="ej-stage__name">{product.name}</h2>
          <div className="ej-stage__buy">
            {price != null && (
              <span className="ej-stage__price">
                <PriceAmount amount={price} currency={currency} />
              </span>
            )}
            <button type="button" className="ej-stage__btn ej-stage__btn--gold" onClick={toForm}>
              {product.is_available ? t('blocks.ej.stage_buy', 'Buy now') : t('blocks.ej.stage_details', 'Details')}
            </button>
          </div>
        </div>

        {notes.length > 0 && (
          <div className="ej-stage__notes">
            <span className="ej-stage__eyebrow">{t('blocks.ej.stage_notes', 'Notes')}</span>
            <div className="ej-stage__chips">
              {notes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  className={`ej-stage__chip${hl === n.id ? ' is-on' : ''}`}
                  data-name={label(n.id)}
                  aria-label={label(n.id)}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setHl(n.id)}
                  onPointerLeave={(e) => e.pointerType === 'mouse' && setHl(null)}
                  onFocus={() => setHl(n.id)}
                  onBlur={() => setHl(null)}
                  onClick={() => setHl(hl === n.id ? null : n.id)}
                >
                  <img src={noteArt(n.id)} alt="" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {music.element}
      {music.controls && (
        <button
          type="button"
          className={`ej-stage__sound${music.controls.audible ? ' is-on' : ''}`}
          aria-pressed={music.controls.audible}
          aria-label={t('blocks.ej.music', 'Music')}
          onClick={music.controls.toggle}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
            {music.controls.audible ? (
              <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" stroke="currentColor" strokeWidth="1.5" fill="none" />
            ) : (
              <path d="M15.5 9.5l5 5m0-5l-5 5" stroke="currentColor" strokeWidth="1.5" fill="none" />
            )}
          </svg>
        </button>
      )}
    </section>
  );
}
