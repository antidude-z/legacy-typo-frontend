// Laravel accepted arbitrary destination URLs; only same-origin app pages are
// retained in the port to avoid open redirects and SPA fallback loops.
export function safeDestination(value, fallback, origin) {
  if (typeof value !== 'string' || !value.trim() || /[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  try {
    const url = new URL(value, origin);
    if (url.origin !== origin || url.username || url.password || !/^\/(orders|accounting|references|options|prices|reports)(?:\/|$)/.test(url.pathname)) return fallback;
    if (/%(?:2f|5c|0[0-9a-f]|1[0-9a-f])/i.test(url.pathname)) return fallback;
    return url.pathname + url.search + url.hash;
  } catch { return fallback; }
}

export function orderEditPath(identity, destination) {
  return `/orders/${identity}?destination=${encodeURIComponent(destination)}`;
}

const ORDER_TABS = {
  blanks: 'blanks',
  prepresses: 'operations',
  redactions: 'operations',
  compiles: 'compile',
  others: 'other',
};

// Keep legacy bookmarks inside the current order editor instead of showing the
// migration placeholder. This is deliberately a parser, not a redirect target:
// query strings and hashes remain under the caller's same-origin URL.
export function orderRoute(pathname, hash = '') {
  const match = pathname.match(/^\/orders\/(\d+)(?:\/(.*))?\/?$/);
  if (!match) return null;
  const orderId = match[1];
  const tail = match[2] ?? '';
  if (!tail || tail === 'edit') return { orderId, tab: hashTab(hash) };
  if (tail === 'copy') return null;
  const parts = tail.split('/');
  const tab = ORDER_TABS[parts[0]];
  if (!tab || parts.length > 4) return null;
  if (parts.length === 1 || parts[1] === 'create') return { orderId, tab };
  if (!/^\d+$/.test(parts[1])) return null;
  if (parts.length === 2 || parts[2] === 'edit' || parts[2] === 'show') {
    return { orderId, tab, blankId: parts[0] === 'blanks' ? parts[1] : null };
  }
  return null;
}

export function hashTab(hash) {
  const value = String(hash || '').replace(/^#/, '');
  return ['total', 'operations', 'blanks', 'compile', 'other', 'history'].includes(value) ? value : 'total';
}

export function billLabel(bill) {
  if (!bill) return ' - Не выбран - ';
  const date = (bill.date ?? bill.bill_date ?? '').split('-').reverse().join('.');
  return `${bill.number}${date ? ` от ${date} г.` : ''}`;
}