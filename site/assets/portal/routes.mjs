export const DEFAULT_ROUTE = { section: 'inicio', sub: '', sheet: null };

export function parseHash(rawHash) {
  const hash = (rawHash || '').trim() || '#/inicio';
  const pathAndQuery = hash.replace(/^#/, '');
  const qIdx = pathAndQuery.indexOf('?');
  const pathPart = qIdx >= 0 ? pathAndQuery.slice(0, qIdx) : pathAndQuery;
  const query = qIdx >= 0 ? pathAndQuery.slice(qIdx + 1) : '';
  const parts = pathPart.split('/').filter(Boolean);
  const section = parts[0] || 'inicio';
  const sub = parts[1] || '';
  let sheet = null;
  if (section === 'cuotas' && sub === 'reportar') sheet = 'reportar';
  if (section === 'cuenta') sheet = 'cuenta';
  return {
    section,
    sub,
    sheet,
    query: new URLSearchParams(query),
  };
}

export function hashFor(route) {
  if (route.sheet === 'reportar') return '#/cuotas/reportar';
  if (route.sheet === 'cuenta') return '#/cuenta';
  if (route.section === 'informacion' && route.sub) return `#/informacion/${route.sub}`;
  return `#/${route.section || 'inicio'}`;
}

export function showSocio(state) {
  return (state.socios || []).length > 0 || (state.roles || []).includes('socio');
}

export function staffRevisionLabel(roles) {
  if (roles.includes('presidente')) return 'Presidencia';
  if (roles.includes('tesorero')) return 'Tesorería';
  if (roles.includes('mesa_directiva')) return 'Mesa directiva';
  if (roles.includes('admin_lectura')) return 'Consulta';
  return '';
}

export function roleChipLabel(roles) {
  const parts = [];
  if (roles.includes('presidente')) parts.push('Presidencia');
  else if (roles.includes('tesorero')) parts.push('Tesorería');
  else if (roles.includes('mesa_directiva')) parts.push('Mesa directiva');
  else if (roles.includes('admin_lectura')) parts.push('Consulta');
  if (roles.includes('socio')) parts.push('Socio');
  return parts.join(' · ') || '';
}

export function canAccessRoute(route, state) {
  const { section, sub, sheet } = route;
  if (section === 'revision') return Boolean(state.staff);
  if (section === 'cuotas') {
    if (sub === 'reportar') return showSocio(state);
    return showSocio(state);
  }
  if (sheet === 'cuenta') return true;
  return ['inicio', 'calendario', 'informacion'].includes(section);
}

export function normalizeRoute(route, state) {
  if (!canAccessRoute(route, state)) {
    return { ...DEFAULT_ROUTE };
  }
  if (route.section === 'cuotas' && route.sub === 'reportar' && !showSocio(state)) {
    return { ...DEFAULT_ROUTE };
  }
  if (route.section === 'revision' && !state.staff) {
    return { ...DEFAULT_ROUTE };
  }
  return route;
}