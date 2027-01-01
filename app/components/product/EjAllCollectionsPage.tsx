import { useQueries, useQuery } from '@tanstack/react-query';
import { useTranslation } from '@salla.sa/twilight-theme-engine/i18n';
import { category as categoryApi } from '@salla.sa/twilight-theme-engine/api/category';
import { product as productApi } from '@salla.sa/twilight-theme-engine/api/product';
import type { ProductListLoaderData } from '@salla.sa/twilight-theme-engine/routes/product-listing';
import type { Category, Product } from '@salla.sa/twilight-theme-engine/types';
import { EjCollections } from '../home/ej/EjBlocks';
import { productMedia } from './EjCollectionPage';

/**
 * Ehab Jasser — "All collections" (the all-products page, `/products`).
 *
 * Instead of one long grid of every product, it shows the collections as tiles,
 * like the home "collections" block: the collection's image (or its first perfume's
 * photo), its name and the names of its perfumes; each tile opens the collection.
 */

export interface CollectionTile {
  image?: string;
  title: string;
  subtitle?: string;
  url: string;
}

export function collectionTile(cat: Category, products: Product[] | undefined, soon: string): CollectionTile {
  const names = (products ?? []).map((p) => p.name).filter(Boolean);
  const photo = (products ?? []).map((p) => productMedia(p).find((m) => !m.video && !m.cutout)?.image).find(Boolean);
  return {
    image: cat.image || photo || undefined,
    title: cat.name,
    subtitle: names.length ? names.slice(0, 5).join(' · ') : products ? soon : undefined,
    url: cat.url,
  };
}

export function EjAllCollectionsPage(_props: ProductListLoaderData) {
  const { t } = useTranslation();
  const { data: categories = [] } = useQuery(categoryApi.queries.list());
  const collections = categories.filter((c) => c && c.name && c.url);
  const results = useQueries({
    queries: collections.map((c) => productApi.queries.list({ source: 'categories', sourceValue: String(c.id) })),
  });
  const soon = t('blocks.ej.soon', 'قريباً');
  const items = collections.map((c, i) => collectionTile(c, results[i]?.data?.items, soon));

  return (
    <div className="ej-all-collections">
      <h1 className="sr-only">{t('blocks.ej.all_collections', 'كل المجموعات')}</h1>
      <EjCollections
        data={{
          eyebrow: t('blocks.ej.collections_eyebrow', 'مجموعاتنا'),
          title: t('blocks.ej.all_collections', 'كل المجموعات'),
          items,
        }}
      />
    </div>
  );
}
