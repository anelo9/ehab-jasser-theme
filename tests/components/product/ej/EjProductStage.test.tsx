import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import type { Product } from '@salla.sa/twilight-theme-engine/types';

const settings: Record<string, unknown> = {};
const documentClass = vi.fn();
vi.mock('@salla.sa/twilight-theme-engine/i18n', () => ({
  useTranslation: () => ({ t: (_k: string, fb?: string) => fb ?? _k }),
}));
vi.mock('@salla.sa/twilight-theme-engine/providers', () => ({
  useTwilight: () => ({ theme: { settings } }),
}));
vi.mock('@salla.sa/twilight-theme-engine/hooks/useDocumentClass', () => ({
  useDocumentClass: (d: unknown) => documentClass(d),
}));
vi.mock('@salla.sa/twilight-theme-engine/api/client', () => ({ getActiveCurrency: (c: string) => c }));
vi.mock('../../../../app/components/product/PriceAmount', () => ({
  PriceAmount: ({ amount }: { amount: unknown }) => <span data-testid="price">{String(amount)}</span>,
}));

import { EjProductStage, stageAllowed, stageCandidates, stagePhoto, stagePhotos } from '../../../../app/components/product/ej/EjProductStage';
import { noteFor, notesFromTags } from '../../../../app/components/product/ej/noteMatch';
import { findCap } from '../../../../app/components/product/ej/bottle';

const product = (over: Partial<Product> = {}) =>
  ({
    id: 7,
    name: '1926',
    subtitle: 'إصدار المئوية',
    price: 970,
    sale_price: null,
    regular_price: 970,
    is_on_sale: false,
    is_available: true,
    currency: 'SAR',
    image: { url: 'https://cdn.salla.sa/x/front.jpg' },
    images: [{ url: 'https://cdn.salla.sa/x/front.jpg' }, { url: 'https://cdn.salla.sa/x/bottle.png' }],
    tags: [{ name: 'برغموت', url: '#' }, { name: 'ورد سنتيفوليا', url: '#' }, { name: 'هدايا', url: '#' }, { name: 'Sandalwood', url: '#' }],
    ...over,
  }) as unknown as Product;

describe('note matching', () => {
  it('reads notes from Arabic and English tags, most specific first', () => {
    expect(noteFor('برغموت')).toBe('bergamot');
    expect(noteFor('الورد البلغاري')).toBe('bulgarian');
    expect(noteFor('ورد')).toBe('rose');
    expect(noteFor('دهن عود هندي')).toBe('oudoil');
    expect(noteFor('العود')).toBe('oud');
    expect(noteFor('Sandalwood')).toBe('sandalwood');
    expect(noteFor('هدايا')).toBeNull();
  });
  it('keeps the merchant wording and drops repeats and non-notes', () => {
    expect(notesFromTags(['برغموت', 'هدايا', 'Bergamot', 'عنبر'])).toEqual([
      { id: 'bergamot', label: 'برغموت' },
      { id: 'amber', label: 'عنبر' },
    ]);
  });
});

describe('cap detection', () => {
  // a bottle: narrow cap rows 0-29 (width 20), body rows 30-99 (width 60)
  const w = 80, h = 100;
  const bottle = () => {
    const a = new Uint8ClampedArray(w * h);
    for (let y = 0; y < h; y++) {
      const half = y < 30 ? 10 : 30;
      for (let x = 40 - half; x < 40 + half; x++) a[y * w + x] = 255;
    }
    return a;
  };
  it('finds where the cap ends and how wide it is', () => {
    const c = findCap(bottle(), w, h)!;
    expect(c).not.toBeNull();
    expect(c.top).toBe(0);
    expect(c.bot).toBe(30);
    expect(c.cw).toBe(20);
    expect(c.x0).toBe(30);
  });
  it('gives up on a shape without a cap', () => {
    const a = new Uint8ClampedArray(w * h).fill(255);
    expect(findCap(a, w, h)).toBeNull();
  });
});

describe('EjProductStage', () => {
  it('uses the first PNG image as the bottle photo', () => {
    expect(stagePhoto(product())).toBe('https://cdn.salla.sa/x/bottle.png');
    expect(stagePhoto(product({ images: [] }))).toBeUndefined();
  });

  it('lists every PNG, main image first, so a cut-out after a white-background PNG is still found', () => {
    const p = product({
      image: { url: 'https://cdn.salla.sa/x/white.png' },
      images: [{ url: 'https://cdn.salla.sa/x/white.png' }, { url: 'https://cdn.salla.sa/x/box.jpg' }, { url: 'https://cdn.salla.sa/x/cut.png' }],
    } as Partial<Product>);
    expect(stagePhotos(p)).toEqual(['https://cdn.salla.sa/x/white.png', 'https://cdn.salla.sa/x/cut.png']);
  });

  it('also tries WebP images, as Salla saves new uploads as WebP', () => {
    const p = product({
      image: { url: 'https://cdn.salla.sa/x/white.png' },
      images: [{ url: 'https://cdn.salla.sa/x/white.png' }, { url: 'https://cdn.salla.sa/x/box.jpg' }, { url: 'https://cdn.salla.sa/x/cut-standard.webp' }],
    } as Partial<Product>);
    expect(stageCandidates(p)).toEqual(['https://cdn.salla.sa/x/white.png', 'https://cdn.salla.sa/x/cut-standard.webp']);
    // the stage still turns on only for a product with a PNG
    expect(stagePhotos(p)).toEqual(['https://cdn.salla.sa/x/white.png']);
  });

  it('shows the stage with name, price, buy button and note buttons', () => {
    const { container, getByText, getByRole } = render(<EjProductStage product={product()} />);
    expect(container.querySelector('.ej-stage')).not.toBeNull();
    expect(getByRole('heading', { name: '1926' })).toBeTruthy();
    expect(getByText('إصدار المئوية')).toBeTruthy();
    expect(getByText('970')).toBeTruthy();
    expect(getByRole('button', { name: 'Buy now' })).toBeTruthy();
    const chips = container.querySelectorAll('.ej-stage__chip');
    expect([...chips].map((c) => c.getAttribute('aria-label'))).toEqual(['برغموت', 'ورد سنتيفوليا', 'Sandalwood']);
    // still photo until WebGL is ready (jsdom has none)
    expect(container.querySelector('img.ej-stage__still')?.getAttribute('src')).toBe('https://cdn.salla.sa/x/bottle.png');
    expect(documentClass).toHaveBeenLastCalledWith({ body: { class: ['ej-header-over', 'ej-header-over--white-logo'] } });
  });

  it('stays off for products without a transparent PNG, or when switched off', () => {
    const none = render(<EjProductStage product={product({ images: [] })} />);
    expect(none.container.querySelector('.ej-stage')).toBeNull();
    settings.ej_stage_enabled = false;
    const off = render(<EjProductStage product={product()} />);
    expect(off.container.querySelector('.ej-stage')).toBeNull();
    delete settings.ej_stage_enabled;
  });

  it('shows the stage only on the perfumes listed in the settings', () => {
    expect(stageAllowed({ id: 7, name: '1926' }, '')).toBe(true);
    expect(stageAllowed({ id: 7, name: '1926' }, null)).toBe(true);
    expect(stageAllowed({ id: 1223970452, name: 'برقموت' }, '1223970452, 1146139238')).toBe(true);
    expect(stageAllowed({ id: 1146139238, name: 'ڤيلور Velour' }, 'p1146139238')).toBe(true);
    expect(stageAllowed({ id: 5, name: 'ڤيلور Velour' }, '1926، velour')).toBe(true);
    expect(stageAllowed({ id: 45351333, name: 'ساوث' }, '1223970452, 1146139238')).toBe(false);
    settings.ej_stage_products = '99';
    const hidden = render(<EjProductStage product={product()} />);
    expect(hidden.container.querySelector('.ej-stage')).toBeNull();
    settings.ej_stage_products = '7';
    const shown = render(<EjProductStage product={product()} />);
    expect(shown.container.querySelector('.ej-stage')).not.toBeNull();
    delete settings.ej_stage_products;
  });

  it('adds a music button only when a music link is set', () => {
    const quiet = render(<EjProductStage product={product()} />);
    expect(quiet.queryByRole('button', { name: 'Music' })).toBeNull();
    settings.ej_music_url = 'https://cdn.example.com/m.mp3';
    const withMusic = render(<EjProductStage product={product()} />);
    expect(withMusic.getByRole('button', { name: 'Music' })).toBeTruthy();
    expect(withMusic.container.querySelector('audio')?.getAttribute('src')).toBe('https://cdn.example.com/m.mp3');
    delete settings.ej_music_url;
  });
});
