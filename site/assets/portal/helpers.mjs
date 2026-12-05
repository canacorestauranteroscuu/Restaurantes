import { hoyChihuahua } from './money.mjs';

export const MESA_DIRECTIVA_ROLES = ['presidente', 'tesorero', 'mesa_directiva'];

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function saludoChihuahua(now = new Date()) {
  const hoy = hoyChihuahua(now);
  const parts = hoy.split('-').map(Number);
  const hour = new Date(now.toLocaleString('en-US', { timeZone: 'America/Chihuahua' })).getHours();
  let word = 'Buenas noches';
  if (hour >= 5 && hour < 12) word = 'Buenos días';
  else if (hour >= 12 && hour < 19) word = 'Buenas tardes';
  return { saludo: word, hoy, parts };
}

/** Public directory ficha URL when the socio has a slug (anchor #r-<slug>). */
export function directorioFichaHref(socio) {
  const slug = String(socio?.slug || '').trim();
  if (!slug) return '';
  return `/restaurantes/#r-${slug}`;
}

export function logoUrl(slug, version) {
  if (!slug) return '';
  const v = version ? `?v=${encodeURIComponent(version)}` : '';
  return `/assets/logos/${slug}.webp${v}`;
}

export function monogram(nombre) {
  const parts = String(nombre || 'S').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function primarySocio(state) {
  return (state.socios || [])[0] || null;
}

export function esMesaDirectiva(roles = []) {
  return roles.some((r) => MESA_DIRECTIVA_ROLES.includes(r));
}

export function esPresidente(roles = []) {
  return roles.includes('presidente');
}

export function puedeCambiarRolesPortal(roles = []) {
  return esPresidente(roles);
}

export function canEditEventos(roles) {
  return esMesaDirectiva(roles);
}

export function canManageUsuarios(roles) {
  return esMesaDirectiva(roles);
}

export function contactoEstadoLabel(estado) {
  const map = {
    sin_invitar: 'Sin invitar',
    invitado: 'Invitado',
    activo: 'Activo',
  };
  return map[String(estado || '').toLowerCase()] || 'Sin invitar';
}

export function portalRolesList(contact) {
  const raw = contact?.portal_roles;
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

/** UI tier Socio / Mesa directiva (presidente y tesorero cuentan como mesa directiva). */
export function portalTierFromRoles(roles = []) {
  if (roles.includes('presidente') || roles.includes('tesorero') || roles.includes('mesa_directiva')) {
    return 'mesa_directiva';
  }
  return 'socio';
}

export function portalTierRoleLocked(roles = []) {
  return roles.includes('presidente') || roles.includes('tesorero');
}