/** Louie: activa → Pagado sin fecha; vencida / en_revision según spec; sin fila → Sin registro. */

function renovacionesDeAnio(renovaciones, socioId, anio) {
  return (renovaciones || []).filter((r) => r.socioId === socioId && Number(r.anio) === Number(anio));
}

export function membresiaDe(state, socioId, anio) {
  return (state.membresias || []).find((m) => m.socioId === socioId && Number(m.anio) === Number(anio));
}

export function estadoMembresiaAnio(state, socioId, anio) {
  const row = membresiaDe(state, socioId, anio);
  const renovs = renovacionesDeAnio(state.renovaciones, socioId, anio);
  const pendiente = renovs.find((r) => r.estado === 'pendiente');

  if (row?.estado === 'activa') {
    return {
      word: 'Pagado',
      sub: 'Membresía activa',
      chip: 'Activa',
      chipClass: 'chip-ok',
      kind: 'paid',
      hidePaymentDatesForYear: true,
    };
  }
  if (pendiente || row?.estado === 'en_revision') {
    return {
      word: 'Aviso recibido',
      sub: 'La Sección revisa su comprobante. La meta es resolverlo en 24 horas.',
      chip: 'En revisión',
      chipClass: 'chip-info',
      kind: 'review',
    };
  }
  if (row?.estado === 'vencida') {
    return {
      word: 'Vencida',
      sub: '',
      chip: 'Vencida',
      chipClass: 'chip-warn',
      kind: 'vencida',
      showReport: true,
    };
  }
  const rechazada = renovs.find((r) => r.estado === 'rechazada');
  if (rechazada && !pendiente) {
    return {
      word: 'Por pagar',
      sub: 'Su último aviso fue rechazado: ver motivo',
      chip: '',
      chipClass: '',
      kind: 'rechazada',
      showReport: true,
    };
  }
  if (!row) {
    return {
      word: 'Sin registro',
      sub: '',
      chip: '',
      chipClass: '',
      kind: 'empty',
      showReport: true,
    };
  }
  return {
    word: 'Por pagar',
    sub: '',
    chip: '',
    chipClass: '',
    kind: 'due',
    showReport: true,
  };
}

/** Oculta «Pagó el …» en historial para años con membresía activa (p. ej. 2026). */
export function shouldShowHistorialFecha(state, socioId, anioRenovacion) {
  const est = estadoMembresiaAnio(state, socioId, anioRenovacion);
  return !est.hidePaymentDatesForYear;
}

const RENOV_ESTADO = {
  pendiente: { label: 'Pendiente', chipClass: 'chip-info' },
  aprobada: { label: 'Aprobada', chipClass: 'chip-ok' },
  rechazada: { label: 'Rechazado', chipClass: 'chip-danger' },
};

export function historialRenovacionMeta(r, state) {
  const chip = RENOV_ESTADO[r.estado] || { label: r.estado, chipClass: 'chip-plain' };
  const showFecha = shouldShowHistorialFecha(state, r.socioId, r.anio);
  return { chip, showFecha };
}