function blob(error) {
  return `${error?.code || ''} ${error?.message || ''} ${error?.msg || ''} ${error?.error_code || ''} ${error?.status || ''}`.toLowerCase();
}

export const INVITED_PENDING_SEND_MESSAGE =
  'Ya tienes una invitación. Usa el código que llegó a tu correo de invitación, o pide a tu mesa directiva que te la reenvíe.';

const GENERIC_INVITE_ONLY_MESSAGE =
  'No pudimos enviar el código. El acceso es solo por invitación de la Sección.';

/** Invited / existing auth user who must use the invitation OTP flow, not sendCode. */
export function isInvitedPendingSendError(error) {
  const text = blob(error);
  if (text.includes('user not found') || text.includes('user_not_found')) return false;
  if (
    text.includes('email_not_confirmed')
    || text.includes('email not confirmed')
    || text.includes('not confirmed')
    || text.includes('confirm your email')
  ) {
    return true;
  }
  if (
    text.includes('user_already_exists')
    || text.includes('already been registered')
    || text.includes('already registered')
    || text.includes('user already')
  ) {
    return true;
  }
  if (text.includes('otp_disabled') || text.includes('otp disabled')) return true;
  if (text.includes('signup') && text.includes('not allowed') && !text.includes('not found')) return true;
  return false;
}

export function mapAuthError(error, phase) {
  const text = blob(error);
  if (
    text.includes('over_request_rate_limit')
    || text.includes('over_email_send_rate_limit')
    || text.includes('rate limit')
    || text.includes('too many')
  ) {
    return 'Demasiados intentos. Espera unos minutos antes de volver a intentarlo.';
  }
  if (phase === 'verify' && (text.includes('otp_expired') || text.includes('expired'))) {
    return 'El código venció. Solicita uno nuevo.';
  }
  if (phase === 'verify' && (text.includes('otp_invalid') || text.includes('invalid') || text.includes('token'))) {
    return 'El código no coincide. Revisa los 6 dígitos e intenta de nuevo.';
  }
  if (phase === 'send' && isInvitedPendingSendError(error)) {
    return INVITED_PENDING_SEND_MESSAGE;
  }
  if (
    phase === 'send'
    && (
      text.includes('otp_disabled')
      || text.includes('signup')
      || text.includes('signups not allowed')
      || text.includes('user not found')
      || text.includes('not allowed')
      || text.includes('user_not_found')
    )
  ) {
    return GENERIC_INVITE_ONLY_MESSAGE;
  }
  if (phase === 'password' && (text.includes('weak') || text.includes('password'))) {
    return 'La contraseña no cumple la política del portal. Usa al menos 10 caracteres, con mayúscula, minúscula, dígito y símbolo.';
  }
  if (phase === 'send') return 'No pudimos enviar el código. Intenta de nuevo en un momento.';
  if (phase === 'verify') return 'No pudimos verificar el código. Intenta de nuevo.';
  return 'No pudimos completar la solicitud. Intenta de nuevo.';
}

const RPC_MAP = [
  ['no puede aprobar su propia renovacion', 'Eres socio de esta ficha, así que no puedes aprobar este pago. Corresponde al otro firmante.'],
  ['no puede rechazar su propia renovacion', 'Eres socio de esta ficha, así que no puedes rechazar este pago. Corresponde al otro firmante.'],
  ['ya hay una renovacion aprobada para ese año', 'Ese socio ya tiene una renovación aprobada para ese año.'],
  ['fecha_pago no puede ser futura', 'La fecha del pago no puede ser posterior a hoy en Chihuahua.'],
  ['la diferencia de monto requiere motivo', 'Ese cambio de monto necesita un motivo.'],
  ['requiere motivo', 'Escribe el motivo para continuar.'],
  ['monto invalido', 'El monto tiene que ser cero o más, con a lo más 2 decimales.'],
  ['solo tesorero o presidente pueden aprobar', 'Tu cuenta solo puede consultar, no aprobar.'],
  ['solo tesorero o presidente pueden rechazar', 'Tu cuenta solo puede consultar, no rechazar.'],
  ['la renovacion no esta pendiente', 'Ese pago ya no está pendiente.'],
  ['renovacion no encontrada', 'No encontramos ese pago.'],
  ['no hay cuota_anual', 'No hay una cuota configurada para ese año.'],
  ['no autorizado', 'No tienes permiso para consultar esa ficha.'],
  ['solo presidencia puede cambiar roles', 'Solo la presidencia puede cambiar roles del portal.'],
];

export function mapRpcError(error) {
  const text = `${error?.message || ''} ${error?.details || ''} ${error?.hint || ''}`.toLowerCase();
  for (const [needle, copy] of RPC_MAP) {
    if (text.includes(needle)) return { needsMotivo: needle.includes('motivo'), message: copy };
  }
  return { needsMotivo: false, message: 'No pudimos registrar la decisión. Intenta de nuevo.' };
}

export function motivoNecesario({ reportado, esperado, fechaOriginal, fechaNueva, override, esperadoNuevo }) {
  if (reportado != null && esperado != null && Number(reportado) !== Number(esperado)) return true;
  if (override != null && override !== '' && Number(override) !== Number(esperadoNuevo ?? esperado)) return true;
  if (fechaNueva && fechaOriginal && fechaNueva !== fechaOriginal && Number(esperadoNuevo) !== Number(esperado)) return true;
  return false;
}