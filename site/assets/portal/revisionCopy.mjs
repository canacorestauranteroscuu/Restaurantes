/** Intro de la cola de revisión según roles del viewer (tú). */
export function revisionQueueIntro(roles, lectura) {
  if (lectura) {
    return 'Puedes consultar la cola. Aprobar y rechazar corresponde al tesorero o a la presidencia.';
  }
  const isPresidente = roles.includes('presidente');
  const isTesorero = roles.includes('tesorero');
  if (isPresidente && !isTesorero) {
    return 'La meta es resolver cada pago en 24 horas. Tú o el tesorero pueden decidirlo, cualquiera de los dos.';
  }
  if (isTesorero && !isPresidente) {
    return 'La meta es resolver cada pago en 24 horas. Tú o la presidencia pueden decidirlo, cualquiera de los dos.';
  }
  return 'La meta es resolver cada pago en 24 horas. Tú o la presidencia pueden decidirlo, cualquiera de los dos.';
}