import { useLocation, useTwilight } from '@salla.sa/twilight-theme-engine/providers';
import type { ProductListLoaderData } from '@salla.sa/twilight-theme-engine/routes/product-listing';
import { ProductListPage } from './ProductListPage';
import { EjAllCollectionsPage } from './EjAllCollectionsPage';

/**
 * The listing page (`product:list-page`): the all-products page shows the collections
 * as tiles, with a link to the full grid (`?view=all`). Categories, search and every
 * other listing keep the theme's own page (the merchant's blocks, hero included, sit
 * on category pages as usual).
 */
export function EjListingPage(props: ProductListLoaderData) {
  const { theme } = useTwilight();
  const location = useLocation();
  const settings = theme?.settings as { ej_all_collections?: unknown } | undefined;
  const wantsAll = new URLSearchParams(location.searchStr ?? '').get('view') === 'all';
  if (settings?.ej_all_collections !== false && props.source.type === 'latest' && !wantsAll) {
    return <EjAllCollectionsPage {...props} />;
  }
  return <ProductListPage {...props} />;
}
