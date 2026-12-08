/**
 * Formatting helpers for prices, currency labels, and timestamps.
 */

export function formatCurrency(amount, season) {
  const numeric = Number(amount ?? 0);
  if (!Number.isFinite(numeric)) return '0';

  const formattedNumber = numeric.toLocaleString('en-US');
  const label = (season?.currencyLabel || 'PTS').trim();
  const position = season?.currencyPosition || 'suffix';

  if (!label) return formattedNumber;
  if (position === 'prefix') {
    return `${label}${formattedNumber}`;
  }
  return `${formattedNumber} ${label}`;
}

/**
 * Compact display helper for large numbers in tight cards (e.g., 1,000 -> 1k)
 */
export function formatCompactCurrency(amount, season) {
  const numeric = Number(amount ?? 0);
  if (!Number.isFinite(numeric)) return '0';

  let compact;
  if (Math.abs(numeric) >= 1_000_000) {
    compact = `${(numeric / 1_000_000).toFixed(numeric % 1_000_000 === 0 ? 0 : 1)}M`;
  } else if (Math.abs(numeric) >= 1_000) {
    compact = `${(numeric / 1_000).toFixed(numeric % 1_000 === 0 ? 0 : 1)}k`;
  } else {
    compact = String(numeric);
  }

  const label = (season?.currencyLabel || 'PTS').trim();
  const position = season?.currencyPosition || 'suffix';

  if (!label) return compact;
  return position === 'prefix' ? `${label}${compact}` : `${compact} ${label}`;
}

export function formatTimestamp(value) {
  if (!value) return '—';
  const date = typeof value?.toDate === 'function' ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
