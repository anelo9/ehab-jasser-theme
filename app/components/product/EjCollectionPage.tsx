import { useEffect, useRef } from 'react';
import { Link } from '@salla.sa/twilight-theme-engine/common';
import { useDocumentClass } from '@salla.sa/twilight-theme-engine/hooks/useDocumentClass';
import { useTranslation } from '@salla.sa/twilight-theme-engine/i18n';
import type { ProductListLoaderData } from '@salla.sa/twilight-theme-engine/routes/product-listing';
import type { Category, Product, ProductImage } from '@salla.sa/twilight-theme-engine/types';
import { getCdnImageSrcSet, getCdnImageUrl } from '@salla.sa/twilight-theme-engine/utils/cdn-image';
import { useMotionAllowed } from '../../hooks/useMotionAllowed';

/**
 * Ehab Jasser — collection page (a category opened from the menu).
 *
 * Laid out like the reference site's collection pages, on a white page:
 *  1. a full-screen image of the collection with its name centred near the bottom
 *     (the header sits transparent on it);
 *  2. a centred introduction (the category description);
 *  3. one row per perfume: the photo (or video) fills one half of the screen edge
 *     to edge, the other half holds a small line of notes, the name, a paragraph
 *     and an outlined "Discover" button; rows alternate sides;
 *  4. a quiet quote band closing the page.
 */

export interface MediaItem {
  image?: string;
  video?: string;
  /** A cut-out bottle (transparent PNG): shown whole on a cream panel, not cropped. */
  cutout?: boolean;
}

const TEXT_LIMIT = 320;

/** Plain text of an HTML description, cut at a word near `limit` characters. */
export function plainExcerpt(html: string | null | undefined, limit = TEXT_LIMIT): string | undefined {
  if (!html) return undefined;
  const plain = html
    .replace(/<(br|\/p|\/div|\/li)[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (!plain) return undefined;
  if (plain.length <= limit) return plain;
  const cut = plain.slice(0, limit);
  const space = cut.lastIndexOf(' ');
  return `${(space > limit * 0.6 ? cut.slice(0, space) : cut).replace(/[،,.;:\s]+$/, '')}…`;
}

function isCutout(url: string | undefined): boolean {
  return !!url && /\.png(\?|$)/i.test(url);
}

/** A product's photos and videos, photos first; cut-out PNGs only when nothing else exists. */
export function productMedia(product: Product): MediaItem[] {
  const images: ProductImage[] = product.images?.length ? product.images : product.image ? [product.image] : [];
  const items: MediaItem[] = [];
  const cutouts: MediaItem[] = [];
  for (const img of images) {
    const video = img.video_url || undefined;
    if (!img.url && !video) continue;
    if (!video && isCutout(img.url)) cutouts.push({ image: img.url, cutout: true });
    else items.push(video ? { image: img.url, video } : { image: img.url });
  }
  return items.length ? items : cutouts;
}

/** The collection's cover: the category image, else the first perfume's photo. */
export function collectionCover(category: Category | undefined, products: Product[]): MediaItem | undefined {
  if (category?.image) return { image: category.image };
  for (const p of products) {
    const photo = productMedia(p).find((m) => !m.cutout);
    if (photo) return photo;
  }
  return undefined;
}

/** The notes line above a perfume's name: its tags, else its promotion title. */
export function notesOf(product: Product): string | undefined {
  const tags = (product.tags ?? [])
    .map((tag) => tag?.name)
    .filter((name): name is string => !!name && !!name.trim())
    .slice(0, 3);
  if (tags.length) return tags.join(' · ');
  return product.promotion_title || undefined;
}

function Media({ item, alt, sizes, eager }: { item: MediaItem; alt: string; sizes: string; eager?: boolean }) {
  const motion = useMotionAllowed();
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (motion) void v.play()?.catch(() => undefined);
    else v.pause();
  }, [motion]);
  const poster = item.image ? (getCdnImageUrl(item.image, { width: 1600 }) ?? item.image) : undefined;
  if (item.video) {
    return (
      <video
        ref={ref}
        className="ej-coll-media__el"
        src={item.video}
        poster={poster}
        muted
        loop
        playsInline
        autoPlay={motion}
        preload="metadata"
        aria-label={alt}
      />
    );
  }
  if (!item.image) return null;
  return (
    <img
      className="ej-coll-media__el"
      src={getCdnImageUrl(item.image, { width: 1600 }) ?? item.image}
      srcSet={getCdnImageSrcSet(item.image, [640, 960, 1280, 1600, 2000])}
      sizes={sizes}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={eager ? 'high' : undefined}
      decoding="async"
    />
  );
}

export function EjCollectionPage({ page, source, products }: ProductListLoaderData) {
  const { t } = useTranslation();
  const category = source.entity as Category | undefined;
  const name = category?.name || page.title;
  const cover = collectionCover(category, products);
  const intro = plainExcerpt(category?.description ?? category?.metadata?.description, 600);
  const discover = t('blocks.ej.discover', 'اكتشف');

  // Transparent header with a white logo over the cover (styles: luxury.scss `body.ej-header-over`).
  useDocumentClass({ body: { class: cover ? ['ej-header-over', 'ej-header-over--white-logo'] : [] } });

  return (
    <div className="ej-coll">
      <section className={`ej-coll-hero${cover ? '' : ' ej-coll-hero--plain'}`}>
        {cover && (
          <div className="ej-coll-hero__media">
            <Media item={cover} alt={name} sizes="100vw" eager />
          </div>
        )}
        <div className="ej-coll-hero__text">
          <span className="ej-coll-hero__eyebrow">{t('blocks.ej.collection', 'الكولكشن')}</span>
          <h1 className="ej-coll-hero__title">{name}</h1>
        </div>
      </section>

      {intro && (
        <section className="ej-coll-intro">
          <p className="ej-coll-intro__text">{intro}</p>
        </section>
      )}

      <div className="ej-coll-rows">
        {products.map((product, i) => {
          const media = productMedia(product)[0];
          const text = product.subtitle?.trim() || plainExcerpt(product.description);
          const notes = notesOf(product);
          return (
            <article
              key={product.id}
              className={`ej-coll-row${i % 2 ? ' ej-coll-row--flip' : ''}`}
              aria-labelledby={`ej-coll-${product.id}`}
            >
              <Link
                to={product.url}
                className={`ej-coll-media${media?.cutout ? ' ej-coll-media--cutout' : ''}`}
                aria-label={product.name}
              >
                {media && <Media item={media} alt={product.name} sizes="(min-width: 768px) 50vw, 100vw" />}
              </Link>
              <div className="ej-coll-row__text">
                {notes && <span className="ej-coll-row__eyebrow">{notes}</span>}
                <h2 className="ej-coll-row__title" id={`ej-coll-${product.id}`}>
                  {product.name}
                </h2>
                {text && <p className="ej-coll-row__desc">{text}</p>}
                <Link to={product.url} className="ej-coll-btn">
                  {discover}
                </Link>
              </div>
            </article>
          );
        })}
      </div>

      <section className="ej-coll-quote" aria-label={t('blocks.ej.quote_label', 'كلمة العطّار')}>
        <span className="ej-coll-quote__mark" aria-hidden="true">
          “
        </span>
        <p className="ej-coll-quote__text">{t('blocks.ej.quote', 'العطر قصيدة بليّا حروف')}</p>
        <span className="ej-coll-quote__by">{t('blocks.ej.quote_by', 'العطّار إيهاب الجاسر')}</span>
        <span className="ej-coll-quote__mark" aria-hidden="true">
          ”
        </span>
      </section>
    </div>
  );
}
