const TZ = 'America/Chihuahua';

const fmtWeekday = new Intl.DateTimeFormat('es-MX', { weekday: 'long', timeZone: TZ });
const fmtTime = new Intl.DateTimeFormat('es-MX', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: TZ,
});

function parseInstant(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Día civil y mes abreviado en America/Chihuahua (bloque de fecha del calendario). */
export function fechaCivilChihuahua(iso) {
  const date = parseInstant(iso);
  if (!date) return { y: 0, m: 0, d: 0, abbr: '' };
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t)?.value || '';
  const y = Number(get('year'));
  const m = Number(get('month'));
  const d = Number(get('day'));
  const abbr = new Intl.DateTimeFormat('es-MX', { month: 'short', timeZone: TZ })
    .format(date)
    .replace(/\./g, '')
    .slice(0, 3)
    .toUpperCase();
  return { y, m, d, abbr };
}

function formatHoraPart(date) {
  if (!date) return '';
  return fmtTime.format(date).replace(/\s*a\.? ?m\.?/iu, ' a. m.').replace(/\s*p\.? ?m\.?/iu, ' p. m.');
}

export function formatoHoraEvento(startsAt, endsAt) {
  const start = parseInstant(startsAt);
  if (!start) return '';
  const end = parseInstant(endsAt);
  const day = fmtWeekday.format(start);
  const cap = `${day.charAt(0).toUpperCase()}${day.slice(1)}`;
  const t0 = formatHoraPart(start);
  if (!end || end <= start) return `${cap} · ${t0}`;
  const t1 = formatHoraPart(end);
  return `${cap} · ${t0} a ${t1}`;
}

export function tipoEventoDesdeHorario(startsAt, endsAt) {
  const start = parseInstant(startsAt);
  if (!start) return 'Evento';
  const end = parseInstant(endsAt);
  if (!end) {
    const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: false, timeZone: TZ }).format(start));
    return hour >= 17 ? 'Convivio' : 'Junta mensual';
  }
  const hours = (end.getTime() - start.getTime()) / (3600 * 1000);
  return hours >= 2.5 ? 'Convivio' : 'Junta mensual';
}

export function fotoEvento(tipo) {
  return tipo === 'Junta mensual' ? '/assets/fotos/cocina-equipo.webp' : '';
}

export function normalizeEvento(row) {
  const tipo = tipoEventoDesdeHorario(row.starts_at, row.ends_at);
  return {
    id: row.id,
    titulo: row.title,
    descripcion: row.description || '',
    inicio: row.starts_at,
    fin: row.ends_at || null,
    lugar: row.location || '',
    minutaUrl: row.minuta_url || '',
    createdBy: row.created_by,
    hora: formatoHoraEvento(row.starts_at, row.ends_at),
    tipo,
    foto: fotoEvento(tipo),
  };
}