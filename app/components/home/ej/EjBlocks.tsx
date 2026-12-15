import { memo } from 'react';
import { Link } from '@salla.sa/twilight-theme-engine/common';
import { getCdnImageUrl } from '@salla.sa/twilight-theme-engine/utils/cdn-image';
import { blockLinkUrl } from '../../../lib/blockLink';
import { EjButton, Placeholder, fieldLink, text } from './shared';

/**
 * Ehab Jasser — the smaller home blocks:
 *  - `home.ej-hero`         single banner (full screen or framed)
 *  - `home.ej-intro`        centered statement
 *  - `home.ej-collections`  tall collection tiles
 *  - `home.ej-split`        image beside text
 * Styles: app/styles/06-ehab-jasser/luxury.scss
 */

type Data = Record<string, unknown> & { position?: number };

const img = (src: string | undefined, width: number) =>
  src ? (getCdnImageUrl(src, { width }) ?? src) : undefined;

/* ---------- single banner ---------- */
export const EjHero = memo(function EjHero({ data }: { data: Data }) {
  const image = text(data.image);
  const mobile = text(data.mobile_image);
  const title = text(data.title);
  const boxed = Boolean(data.boxed);
  const first = (data.position ?? 0) === 0;
  return (
    <div
      className={`ej-hero ${boxed ? 'ej-hero--boxed container' : 'ej-hero--full'}${
        data.center_text ? ' ej-hero--center' : ''
      }`}
    >
      <div className="ej-hero__frame">
        {image ? (
          <picture className="ej-hero__media">
            {mobile && <source media="(max-width: 767px)" srcSet={img(mobile, 900)} />}
            <img
              src={img(image, 1920)}
              alt={title ?? ''}
              loading={first ? 'eager' : 'lazy'}
              fetchPriority={first ? 'high' : undefined}
              decoding="async"
            />
          </picture>
        ) : (
          <Placeholder size={boxed ? '1600 × 700' : '1920 × 1080'} />
        )}
        <div className="ej-hero__content">
          {text(data.eyebrow) && <span className="ej-eyebrow ej-eyebrow--light">{text(data.eyebrow)}</span>}
          {title && <h2 className="ej-hero__title">{title}</h2>}
          {text(data.description) && <p className="ej-hero__text">{text(data.description)}</p>}
          <EjButton label={text(data.button_text)} to={fieldLink(data, 'url')} light />
        </div>
      </div>
    </div>
  );
});

/* ---------- centered statement ---------- */
export const EjIntro = memo(function EjIntro({ data }: { data: Data }) {
  return (
    <div className={`ej-intro${data.cream_bg ? ' ej-section--cream' : ''}`}>
      <div className="container">
        <div className="ej-intro__inner">
          {text(data.eyebrow) && <span className="ej-eyebrow">{text(data.eyebrow)}</span>}
          {text(data.title) && <h2 className="ej-title ej-title--lg">{text(data.title)}</h2>}
          <span className="ej-rule" aria-hidden="true" />
          {text(data.description) && <p className="ej-text">{text(data.description)}</p>}
          <EjButton label={text(data.button_text)} to={fieldLink(data, 'url')} />
        </div>
      </div>
    </div>
  );
});

/* ---------- collection tiles ---------- */
interface Tile {
  image?: string;
  title?: string;
  subtitle?: string;
  url?: string;
  url__type?: string;
}

export const EjCollections = memo(function EjCollections({ data }: { data: Data }) {
  const items = (Array.isArray(data.items) ? data.items : []) as Tile[];
  if (!items.length) return null;
  // Up to 4 in one row; 6 or 9 sit as full rows of 3, other counts in rows of 4.
  const cols = items.length <= 4 ? items.length : items.length % 3 === 0 ? 3 : 4;
  return (
    <div className="ej-collections">
      <div className="container">
        {(text(data.eyebrow) || text(data.title)) && (
          <div className="ej-section-head">
            {text(data.eyebrow) && <span className="ej-eyebrow">{text(data.eyebrow)}</span>}
            {text(data.title) && <h2 className="ej-title">{text(data.title)}</h2>}
          </div>
        )}
        <div className={`ej-collections__grid ej-collections__grid--${cols}`}>
          {items.map((item, i) => (
            <Link
              // A settings list whose items have no id.
              // react-doctor-disable-next-line react-doctor/no-array-index-as-key
              key={i}
              to={blockLinkUrl(item) || '#'}
              className="ej-tile"
              aria-label={item.title}
            >
              <span className="ej-tile__media">
                {item.image ? (
                  <img
                    src={img(item.image, 800)}
                    alt={item.title ?? ''}
                    width={800}
                    height={1000}
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <Placeholder size="800 × 1000" tone="light" />
                )}
              </span>
              {text(item.title) && <span className="ej-tile__title">{item.title}</span>}
              {text(item.subtitle) && <span className="ej-tile__subtitle">{item.subtitle}</span>}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
});

/* ---------- image + text ---------- */
export const EjSplit = memo(function EjSplit({ data }: { data: Data }) {
  const image = text(data.image);
  const title = text(data.title);
  const linkText = text(data.link_text);
  return (
    <div
      className={`ej-split${data.image_end ? ' ej-split--reverse' : ''}${
        data.cream_bg ? ' ej-section--cream' : ''
      }`}
    >
      <div className="container">
        <div className="ej-split__grid">
          <div className="ej-split__media">
            {image ? (
              <img
                src={img(image, 1000)}
                alt={title ?? ''}
                width={1000}
                height={1200}
                loading="lazy"
                decoding="async"
              />
            ) : (
              <Placeholder size="1000 × 1200" tone="light" />
            )}
          </div>
          <div className="ej-split__content">
            {text(data.eyebrow) && <span className="ej-eyebrow">{text(data.eyebrow)}</span>}
            {title && <h2 className="ej-title">{title}</h2>}
            {text(data.description) && <p className="ej-text">{text(data.description)}</p>}
            {linkText && (
              <Link to={fieldLink(data, 'url') || '#'} className="ej-link">
                {linkText}
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
