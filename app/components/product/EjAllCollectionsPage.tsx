import { useQueries, useQuery } from '@tanstack/react-query';
import { useTranslation } from '@salla.sa/twilight-theme-engine/i18n';
import { category as categoryApi } from '@salla.sa/twilight-theme-engine/api/category';
import { product as productApi } from '@salla.sa/twilight-theme-engine/api/product';
import type { ProductListLoaderData } from '@salla.sa/twilight-theme-engine/routes/product-listing';
import type { Category, Product } from '@salla.sa/twilight-theme-engine/types';
import { EjCollections } from '../home/ej/EjBlocks';
import { EjButton } from '../home/ej/shared';

/**
 * Ehab Jasser — "All collections" (the all-products page, `/products`, opened from the
 * menu). Instead of one long grid of every product, it shows the collections as tiles,
 * like the home "collections" block: the collection's image (or its first perfume's
 * photo), its name and the names of its perfumes; each tile opens the collection.
 * Under the tiles, "Browse all products" opens the usual grid of every product.
 */

export interface CollectionTile {
  image?: string;
  title: string;
  subtitle?: string;
  url: string;
}

/** The link that shows the plain grid of every product instead of the tiles. */
export const ALL_PRODUCTS_URL = '/products?source=latest&view=all';

/** First real photo of a product: cut-out PNGs (bottle alone) only when nothing else exists. */
function productPhoto(product: Product): string | undefined {
  const urls = [product.image, ...(product.images ?? [])]
    .filter((i) => i && i.type !== 'video' && i.url)
    .map((i) => i!.url as string);
  return urls.find((u) => !/\.png(\?|$)/i.test(u)) ?? urls[0];
}

export function collectionTile(cat: Category, products: Product[] | undefined, soon: string): CollectionTile {
  const names = (products ?? []).map((p) => p.name).filter(Boolean);
  const photo = (products ?? []).map(productPhoto).find(Boolean);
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
      <div className="ej-all-collections__more">
        <EjButton label={t('blocks.ej.view_all_products', 'تصفّح جميع المنتجات')} to={ALL_PRODUCTS_URL} />
      </div>
    </div>
  );
}
