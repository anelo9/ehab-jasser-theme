import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

const state = { search: '', settings: {} as Record<string, unknown> };
vi.mock('@salla.sa/twilight-theme-engine/providers', () => ({
  useLocation: () => ({ searchStr: state.search }),
  useTwilight: () => ({ theme: { settings: state.settings } }),
}));
vi.mock('../../../app/components/product/ProductListPage', () => ({ ProductListPage: () => <div data-testid="grid" /> }));
vi.mock('../../../app/components/product/EjAllCollectionsPage', () => ({
  EjAllCollectionsPage: () => <div data-testid="collections" />,
}));

import { EjListingPage } from '../../../app/components/product/EjListingPage';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const props = (type: string): any => ({ page: {}, source: { type }, query: { sort: '' }, products: [], pagination: {} });

describe('EjListingPage', () => {
  afterEach(cleanup);
  it('shows the collections on the all-products page, and the grid with view=all', () => {
    state.search = '';
    expect(render(<EjListingPage {...props('latest')} />).container.querySelector('[data-testid="collections"]')).not.toBeNull();
    cleanup();
    state.search = '?source=latest&view=all';
    expect(render(<EjListingPage {...props('latest')} />).container.querySelector('[data-testid="grid"]')).not.toBeNull();
    cleanup();
  });

  it('keeps the grid for categories, search, and when switched off', () => {
    state.search = '';
    expect(render(<EjListingPage {...props('categories')} />).container.querySelector('[data-testid="grid"]')).not.toBeNull();
    cleanup();
    expect(render(<EjListingPage {...props('search')} />).container.querySelector('[data-testid="grid"]')).not.toBeNull();
    cleanup();
    state.settings = { ej_all_collections: false };
    expect(render(<EjListingPage {...props('latest')} />).container.querySelector('[data-testid="grid"]')).not.toBeNull();
    cleanup();
    state.settings = {};
  });
});
