import { Link } from '@salla.sa/twilight-theme-engine/common';
import { blockLinkUrl } from '../../../lib/blockLink';

/**
 * Ehab Jasser — pieces shared by the `home.ej-*` blocks.
 * Styles: app/styles/06-ehab-jasser/luxury.scss
 */

/** A string setting, trimmed; `undefined` when empty. Multilingual fields arrive already resolved. */
export function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

/** A link field at the block's top level: `<id>` holds the URL, `<id>__type` the link kind. */
export function fieldLink(data: Record<string, unknown>, id: string): string | undefined {
  return blockLinkUrl({ url: data[id], url__type: data[`${id}__type`] });
}

/**
 * Empty image slot: a soft gradient with the recommended size written on it, so the
 * merchant sees where a photo goes and at what size.
 */
export function Placeholder({ size, tone = 'dark' }: { size: string; tone?: 'dark' | 'light' }) {
  return <span className={`ej-ph ej-ph--${tone}`} data-size={size} aria-hidden="true" />;
}

/** The outline pill button (the theme's main button). Renders nothing without a label. */
export function EjButton({
  label,
  to,
  light,
  large,
}: {
  label?: string;
  to?: string;
  light?: boolean;
  large?: boolean;
}) {
  if (!label) return null;
  return (
    <Link
      to={to || '#'}
      className={`ej-btn${light ? ' ej-btn--light' : ''}${large ? ' ej-btn--lg' : ''}`}
    >
      {label}
    </Link>
  );
}
