import { useTwilight } from '@salla.sa/twilight-theme-engine/providers';
import type { ProductListLoaderData } from '@salla.sa/twilight-theme-engine/routes/product-listing';
import { ProductListPage } from './ProductListPage';
import { EjCollectionPage } from './EjCollectionPage';
import { EjAllCollectionsPage } from './EjAllCollectionsPage';

/**
 * `product:list-page`: a category (a collection from the menu) opens as the
 * Ehab Jasser collection page, one full-screen hero per perfume; the
 * all-products page (`latest`) shows the collections as tiles; every other
 * listing (search, tags, brands, offers) keeps the theme's product grid.
 * Both can be turned off (`ej_collection_showcase`, `ej_all_collections`).
 */
export function EjListingPage(props: ProductListLoaderData) {
  const { theme } = useTwilight();
  const settings = theme?.settings as { ej_collection_showcase?: unknown; ej_all_collections?: unknown } | undefined;
  if (settings?.ej_collection_showcase !== false && props.source.type === 'categories' && props.products.length > 0) {
    return <EjCollectionPage {...props} />;
  }
  if (settings?.ej_all_collections !== false && props.source.type === 'latest') {
    return <EjAllCollectionsPage {...props} />;
  }
  return <ProductListPage {...props} />;
}
