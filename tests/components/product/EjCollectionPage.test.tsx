import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render } from '@testing-library/react';

const theme = { settings: {} as Record<string, unknown> };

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
  useDocumentClass: () => undefined,
}));
vi.mock('@salla.sa/twilight-theme-engine/utils/cdn-image', () => ({
  getCdnImageUrl: (src?: string) => src,
  getCdnImageSrcSet: () => undefined,
}));
vi.mock('@salla.sa/twilight-theme-engine/providers', () => ({
  useTwilight: () => ({ theme }),
}));
vi.mock('../../../app/hooks/useMotionAllowed', () => ({ useMotionAllowed: () => true }));
vi.mock('../../../app/components/product/EjAllCollectionsPage', () => ({
  EjAllCollectionsPage: () => <div data-testid="all-collections">all</div>,
}));
vi.mock('../../../app/components/product/ProductListPage', () => ({
  ProductListPage: () => <div data-testid="grid">grid</div>,
}));

import {
  EjCollectionPage,
  collectionScreens,
  plainExcerpt,
  productMedia,
} from '../../../app/components/product/EjCollectionPage';
import { EjListingPage } from '../../../app/components/product/EjListingPage';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const product = (over: Record<string, unknown>): any => ({
  id: 1,
  name: 'South',
  url: '/south/p1',
  description: '<p>A warm <b>amber</b> scent.</p>',
  image: { url: 'south.jpg' },
  images: [{ url: 'south.jpg' }, { url: 'south-bottle.png' }, { url: 'clip.jpg', video_url: 'https://cdn.x/clip.mp4' }],
  tags: [{ name: 'عنبر', url: '' }, { name: 'صندل', url: '' }],
  ...over,
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const listing = (products: any[], type = 'categories'): any => ({
  page: { title: 'Directions', slug: 'directions' },
  source: {
    type,
    value: '9',
    entity: { id: 9, name: 'عطور اتجاهات', url: '/c9', description: '<p>Four directions.</p>', image: null },
  },
  query: { sort: 'ourSuggest' },
  products,
  pagination: { next: null },
});

describe('EjCollectionPage', () => {
  beforeEach(() => {
    theme.settings = {};
    // @ts-expect-error jsdom has no IntersectionObserver; the showcase treats screens as in view
    delete window.IntersectionObserver;
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it('strips HTML and cuts long text at a word', () => {
    expect(plainExcerpt('<p>One&nbsp;<b>two</b></p>')).toBe('One two');
    const long = plainExcerpt('word '.repeat(80), 40)!;
    expect(long.endsWith('…')).toBe(true);
    expect(long.length).toBeLessThanOrEqual(41);
  });

  it('keeps photos and videos, and skips the cut-out PNG', () => {
    const media = productMedia(product({}));
    expect(media).toEqual([
      { image: 'south.jpg', video: undefined },
      { image: 'clip.jpg', video: 'https://cdn.x/clip.mp4' },
    ]);
  });

  it('uses the cut-out when it is the only picture', () => {
    const media = productMedia(product({ images: [{ url: 'only.png' }] }));
    expect(media).toEqual([{ image: 'only.png', video: undefined, contain: true }]);
  });

  it('builds a collection hero, then one hero per perfume', () => {
    const screens = collectionScreens(
      { id: 9, name: 'عطور اتجاهات', url: '/c9', description: 'Four directions.' },
      'Directions',
      [product({}), product({ id: 2, name: 'North', url: '/north/p2', subtitle: 'Cold and clean', tags: [] })],
      { collection: 'الكولكشن', discover: 'اكتشف' }
    );
    expect(screens).toHaveLength(3);
    expect(screens[0]).toMatchObject({ eyebrow: 'الكولكشن', title: 'عطور اتجاهات', text: 'Four directions.' });
    expect(screens[0].button).toBeUndefined();
    expect(screens[0].media[0]).toEqual({ image: 'south.jpg', video: undefined });
    expect(screens[1]).toMatchObject({
      eyebrow: 'عنبر · صندل',
      title: 'South',
      text: 'A warm amber scent.',
      button: 'اكتشف',
      url: '/south/p1',
    });
    expect(screens[2]).toMatchObject({ title: 'North', text: 'Cold and clean', url: '/north/p2' });
  });

  it('renders every perfume as a full-screen screen with a Discover link', () => {
    const { container, getByRole } = render(
      <EjCollectionPage {...listing([product({}), product({ id: 2, name: 'North', url: '/north/p2' })])} />
    );
    expect(getByRole('heading', { level: 1 }).textContent).toBe('عطور اتجاهات');
    expect(container.querySelectorAll('.ej-screen')).toHaveLength(3);
    const links = [...container.querySelectorAll('a.ej-btn')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/south/p1', '/north/p2']);
  });

  it('opens categories as collection pages and leaves other listings as a grid', () => {
    const cat = render(<EjListingPage {...listing([product({})])} />);
    expect(cat.container.querySelector('.ej-collection-page')).not.toBeNull();
    cat.unmount();

    const search = render(<EjListingPage {...listing([product({})], 'search')} />);
    expect(search.getByTestId('grid')).toBeTruthy();
    search.unmount();

    const empty = render(<EjListingPage {...listing([])} />);
    expect(empty.getByTestId('grid')).toBeTruthy();
    empty.unmount();

    const all = render(<EjListingPage {...listing([product({})], 'latest')} />);
    expect(all.getByTestId('all-collections')).toBeTruthy();
    all.unmount();

    theme.settings = { ej_collection_showcase: false, ej_all_collections: false };
    const off = render(<EjListingPage {...listing([product({})])} />);
    expect(off.getByTestId('grid')).toBeTruthy();
    off.unmount();
    const offAll = render(<EjListingPage {...listing([product({})], 'latest')} />);
    expect(offAll.getByTestId('grid')).toBeTruthy();
  });
});
