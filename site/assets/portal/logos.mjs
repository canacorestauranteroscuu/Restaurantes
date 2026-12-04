const MONO_STOP = new Set(['y', 'de', 'del', 'la', 'el', 'los', 'las', '&']);

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function slugify(name) {
  return String(name ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function monogram(name) {
  const w = String(name ?? '')
    .replace(/[^\p{L}\p{N}\s&]/gu, '')
    .split(/\s+/)
    .filter((x) => x && !MONO_STOP.has(x.toLowerCase()));
  return (w.slice(0, 2).map((x) => x[0]).join('') || String(name ?? '')[0] || '?').toUpperCase();
}

export function logoSrcForNombre(nombre) {
  const slug = slugify(nombre);
  if (!slug) return '';
  return `/assets/logos/${slug}.webp`;
}

/** Restaurant name as plain text (never link-styled). */
export function renderRestauranteNombre(nombre, escapeHtml) {
  const escFn = escapeHtml || esc;
  return `<span class="portal-rest-name">${escFn(nombre)}</span>`;
}

export function renderLogoMark(nombre, size = 'lg') {
  const slug = slugify(nombre);
  const src = logoSrcForNombre(nombre);
  const mono = esc(monogram(nombre));
  const altClass = slug.length % 2 ? ' alt' : '';
  const px = size === 'hero' ? 96 : size === 'lg' ? 76 : 48;
  if (src) {
    return `<span class="portal-logo portal-logo--${size} portal-logo--mono${altClass}">
      <img src="${esc(src)}" alt="" width="${px}" height="${px}" loading="lazy" decoding="async" onerror="this.hidden=true;this.nextElementSibling.hidden=false">
      <span class="portal-logo-fallback" hidden aria-hidden="true">${mono}</span>
    </span>`;
  }
  return `<span class="portal-logo portal-logo--${size} portal-logo--mono${altClass}" aria-hidden="true">${mono}</span>`;
}