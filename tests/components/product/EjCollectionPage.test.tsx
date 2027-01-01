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
  collectionCover,
  notesOf,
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
    expect(productMedia(product({}))).toEqual([
      { image: 'south.jpg' },
      { image: 'clip.jpg', video: 'https://cdn.x/clip.mp4' },
    ]);
  });

  it('uses the cut-out when it is the only picture', () => {
    expect(productMedia(product({ images: [{ url: 'only.png' }] }))).toEqual([{ image: 'only.png', cutout: true }]);
  });

  it('takes the category image as the cover, else the first perfume photo', () => {
    expect(collectionCover({ id: 9, name: 'x', url: '/c', image: 'cover.jpg' }, [product({})])).toEqual({ image: 'cover.jpg' });
    expect(collectionCover(undefined, [product({ images: [{ url: 'a.png' }] }), product({})])).toEqual({ image: 'south.jpg' });
    expect(collectionCover(undefined, [])).toBeUndefined();
  });

  it('shows the notes from the tags', () => {
    expect(notesOf(product({}))).toBe('عنبر · صندل');
    expect(notesOf(product({ tags: [], promotion_title: 'New' }))).toBe('New');
  });

  it('renders the cover, the introduction, one row per perfume and the quote', () => {
    const { container, getByRole } = render(
      <EjCollectionPage
        {...listing([product({}), product({ id: 2, name: 'North', url: '/north/p2', subtitle: 'Cold and clean' })])}
      />
    );
    expect(getByRole('heading', { level: 1 }).textContent).toBe('عطور اتجاهات');
    expect(container.querySelector('.ej-coll-intro__text')?.textContent).toBe('Four directions.');
    const rows = container.querySelectorAll('.ej-coll-row');
    expect(rows).toHaveLength(2);
    expect(rows[1].classList.contains('ej-coll-row--flip')).toBe(true);
    expect(rows[0].querySelector('.ej-coll-row__eyebrow')?.textContent).toBe('عنبر · صندل');
    expect(rows[0].querySelector('.ej-coll-row__desc')?.textContent).toBe('A warm amber scent.');
    expect(rows[1].querySelector('.ej-coll-row__desc')?.textContent).toBe('Cold and clean');
    expect([...container.querySelectorAll('a.ej-coll-btn')].map((a) => a.getAttribute('href'))).toEqual([
      '/south/p1',
      '/north/p2',
    ]);
    expect(container.querySelector('.ej-coll-quote__text')?.textContent).toBe('العطر قصيدة بليّا حروف');
  });

  it('opens categories as collection pages and leaves other listings as a grid', () => {
    const cat = render(<EjListingPage {...listing([product({})])} />);
    expect(cat.container.querySelector('.ej-coll')).not.toBeNull();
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
