import { useMemo } from 'react';
import { useTranslation } from '@salla.sa/twilight-theme-engine/i18n';
import type { ProductListLoaderData } from '@salla.sa/twilight-theme-engine/routes/product-listing';
import type { Category, Product, ProductImage } from '@salla.sa/twilight-theme-engine/types';
import { EjShowcase, type MediaItem, type ScreenData } from '../home/ej/EjShowcase';

/**
 * Ehab Jasser — collection page (a category opened from the menu).
 *
 * Built like the reference site's collection pages: one full-screen hero for the
 * collection (its name and description over its image, or the perfumes' photos),
 * then one full-screen hero per perfume with its photos / video, a line of its
 * notes (the product tags), its name, a short description and a "Discover"
 * button to the product page. Same screens, motion and controls as the home
 * showcase (`EjShowcase`).
 */

const MAX_MEDIA = 4;
const TEXT_LIMIT = 160;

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

/** A cut-out PNG (bottle on a transparent background) is for the 3D stage, not a full-screen photo. */
function isCutout(url: string | undefined): boolean {
  return !!url && /\.png(\?|$)/i.test(url);
}

/** Photos and videos of a product for its hero, cut-outs last (used only when nothing else exists). */
export function productMedia(product: Product): MediaItem[] {
  const images: ProductImage[] = product.images?.length ? product.images : product.image ? [product.image] : [];
  const items: MediaItem[] = [];
  const cutouts: MediaItem[] = [];
  for (const img of images) {
    const video = img.video_url || undefined;
    if (!img.url && !video) continue;
    const item: MediaItem = { image: img.url, video };
    if (!video && isCutout(img.url)) cutouts.push({ ...item, contain: true });
    else items.push(item);
  }
  const list = items.length ? items : cutouts;
  return list.slice(0, MAX_MEDIA);
}

/** The collection hero's media: the category image, else the first photo of each perfume. */
export function collectionMedia(category: Category | undefined, products: Product[]): MediaItem[] {
  if (category?.image) return [{ image: category.image }];
  const firsts = products.map((p) => productMedia(p).find((m) => !m.video) ?? productMedia(p)[0]);
  return firsts.filter((m): m is MediaItem => !!m).slice(0, MAX_MEDIA);
}

/** The notes line above a perfume's name: its tags, else its promotion title. */
function eyebrowOf(product: Product): string | undefined {
  const tags = (product.tags ?? [])
    .map((tag) => tag?.name)
    .filter((name): name is string => !!name && !!name.trim())
    .slice(0, 3);
  if (tags.length) return tags.join(' · ');
  return product.promotion_title || undefined;
}

export function collectionScreens(
  category: Category | undefined,
  title: string,
  products: Product[],
  labels: { collection: string; discover: string }
): ScreenData[] {
  const hero: ScreenData = {
    media: collectionMedia(category, products),
    eyebrow: labels.collection,
    title: category?.name || title,
    text: plainExcerpt(category?.description ?? category?.metadata?.description, 220),
  };
  const perfumes = products.map<ScreenData>((product) => ({
    media: productMedia(product),
    eyebrow: eyebrowOf(product),
    title: product.name,
    text: product.subtitle?.trim() || plainExcerpt(product.description),
    button: labels.discover,
    url: product.url,
  }));
  return [hero, ...perfumes];
}

export function EjCollectionPage({ page, source, products }: ProductListLoaderData) {
  const { t } = useTranslation();
  const category = source.entity as Category | undefined;
  const collection = t('blocks.ej.collection', 'الكولكشن');
  const discover = t('blocks.ej.discover', 'اكتشف');
  const screens = useMemo(
    () => collectionScreens(category, page.title, products, { collection, discover }),
    [category, page.title, products, collection, discover]
  );

  return (
    <div className="ej-collection-page">
      <h1 className="sr-only">{category?.name || page.title}</h1>
      <EjShowcase
        screens={screens}
        data={{ position: 0, header_over: true, white_logo: true, show_dots: true }}
      />
    </div>
  );
}
