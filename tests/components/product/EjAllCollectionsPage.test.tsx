import { describe, it, expect, vi } from 'vitest';

vi.mock('@salla.sa/twilight-theme-engine/api/category', () => ({ category: { queries: { list: () => ({}) } } }));
vi.mock('@salla.sa/twilight-theme-engine/api/product', () => ({ product: { queries: { list: () => ({}) } } }));

import { collectionTile } from '../../../app/components/product/EjAllCollectionsPage';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const cat = (over: Record<string, unknown> = {}): any => ({ id: 1, name: 'عطور اتجاهات', url: '/c1', image: null, ...over });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const p = (name: string, url = `${name}.jpg`): any => ({ id: name, name, url: `/${name}`, image: { url }, images: [{ url }] });

describe('collectionTile', () => {
  it('names the perfumes and takes the first perfume photo when the collection has no image', () => {
    expect(collectionTile(cat(), [p('South'), p('North')], 'قريباً')).toEqual({
      image: 'South.jpg',
      title: 'عطور اتجاهات',
      subtitle: 'South · North',
      url: '/c1',
    });
  });

  it('prefers the collection image, skips cut-out PNGs, and says "soon" when empty', () => {
    expect(collectionTile(cat({ image: 'cover.jpg' }), [p('A', 'a.png')], 'قريباً').image).toBe('cover.jpg');
    expect(collectionTile(cat(), [], 'قريباً').subtitle).toBe('قريباً');
    expect(collectionTile(cat(), undefined, 'قريباً').subtitle).toBeUndefined();
  });
});

