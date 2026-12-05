const TZ = 'America/Chihuahua';

export const EVENTOS_LOAD_DEFAULT_MSG = 'No pudimos cargar el calendario.';

export function applyEventosLoad(state, result) {
  if (result.ok) {
    state.eventos = result.eventos;
    state.eventosLoadError = '';
    return true;
  }
  state.eventosLoadError = result.message || EVENTOS_LOAD_DEFAULT_MSG;
  return false;
}

/** Reintento manual del calendario (botón Reintentar). */
export async function reloadEventosCalendar(state, loadEventos) {
  state.eventosRetrying = true;
  try {
    const result = await loadEventos();
    return applyEventosLoad(state, result);
  } finally {
    state.eventosRetrying = false;
  }
}

export function combineEventoIso(fecha, hora) {
  if (!fecha || !hora) return '';
  const d = new Date(`${fecha}T${hora}:00`);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

export function splitEventoIso(iso) {
  if (!iso) return { fecha: '', hora: '' };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { fecha: '', hora: '' };
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t)?.value || '';
  return {
    fecha: `${get('year')}-${get('month')}-${get('day')}`,
    hora: `${get('hour')}:${get('minute')}`,
  };
}

export function emptyEventoFormDraft() {
  return {
    id: '',
    titulo: '',
    descripcion: '',
    fecha: '',
    hora: '',
    fin_fecha: '',
    fin_hora: '',
    lugar: '',
    minuta_url: '',
  };
}

/** @param {FormData} data @param {string} [id] */
export function eventoDraftFromFormData(data, id = '') {
  return {
    id: id || '',
    titulo: String(data.get('titulo') ?? ''),
    descripcion: String(data.get('descripcion') ?? ''),
    fecha: String(data.get('fecha') ?? ''),
    hora: String(data.get('hora') ?? ''),
    fin_fecha: String(data.get('fin_fecha') ?? ''),
    fin_hora: String(data.get('fin_hora') ?? ''),
    lugar: String(data.get('lugar') ?? ''),
    minuta_url: String(data.get('minuta_url') ?? ''),
  };
}

/** Al salir de Calendario, el borrador de edición no debe persistir. */
export function shouldClearEventoFormDraftOnLeave(prevSection, nextSection) {
  return prevSection === 'calendario' && nextSection !== 'calendario';
}

/** Tras eliminar el evento en edición, vaciar el borrador. */
export function eventoFormDraftAfterDelete(draft, deletedId) {
  if (!draft?.id || draft.id !== deletedId) return draft ?? null;
  return null;
}

export function eventoDraftFromEvento(ev) {
  const start = splitEventoIso(ev.inicio);
  const end = splitEventoIso(ev.fin);
  return {
    id: ev.id || '',
    titulo: ev.titulo || '',
    descripcion: ev.descripcion || '',
    fecha: start.fecha,
    hora: start.hora,
    fin_fecha: end.fecha,
    fin_hora: end.hora,
    lugar: ev.lugar || '',
    minuta_url: ev.minutaUrl || '',
  };
}