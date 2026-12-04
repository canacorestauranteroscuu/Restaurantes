/** Hash routes for the logged-in portal shell (#inicio, #cuotas, …). */

export const ROUTES = [
  { id: 'inicio', label: 'Inicio', icon: 'home' },
  { id: 'ficha', label: 'Mi restaurante', icon: 'store' },
  { id: 'cuotas', label: 'Cuotas y pagos', icon: 'payments' },
  { id: 'calendario', label: 'Calendario', icon: 'calendar' },
  { id: 'info', label: 'Información', icon: 'info' },
  { id: 'staff', label: 'Presidencia/Tesorería', icon: 'shield', staffOnly: true },
];

export const ROUTE_CUENTA = { id: 'cuenta', label: 'Mi cuenta', icon: 'person' };

const PUBLIC_IDS = new Set([...ROUTES.map((r) => r.id), ROUTE_CUENTA.id]);

export function parseRouteFromHash(hash = '') {
  const raw = String(hash || '').replace(/^#/, '').trim().toLowerCase();
  if (!raw || raw === 'inicio') return 'inicio';
  return PUBLIC_IDS.has(raw) ? raw : 'inicio';
}

export function routeAllowed(routeId, { staff = false, hasSocio = false } = {}) {
  if (routeId === ROUTE_CUENTA.id) return true;
  const def = ROUTES.find((r) => r.id === routeId);
  if (!def) return false;
  if (def.staffOnly && !staff) return false;
  if ((routeId === 'ficha' || routeId === 'cuotas') && !hasSocio) {
    return routeId === 'cuotas' ? hasSocio : true;
  }
  return true;
}

export function defaultRouteFor({ staff = false, hasSocio = false } = {}) {
  if (staff && !hasSocio) return 'staff';
  return 'inicio';
}

export function navRoutes({ staff = false } = {}) {
  return ROUTES.filter((r) => !r.staffOnly || staff);
}