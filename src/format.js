const GROUP = /\B(?=(\d{3})+(?!\d))/g;

function groupDigits(n) {
  return String(n).replace(GROUP, '.');
}

export function formatVND(amount) {
  const neg = amount < 0;
  return (neg ? '-' : '') + groupDigits(Math.abs(Math.round(amount))) + 'đ';
}

export function formatCompact(amount) {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    const millions = abs / 1_000_000;
    const text = millions.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
    return `${sign}${text}tr`;
  }
  if (abs >= 1000) {
    return `${sign}${Math.round(abs / 1000)}k`;
  }
  return `${sign}${abs}`;
}

function pad(n) {
  return String(n).padStart(2, '0');
}

export function formatDate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function monthKey(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function parseVNDate(s) {
  const [y, m, day] = s.split('-').map(Number);
  return new Date(y, m - 1, day);
}
