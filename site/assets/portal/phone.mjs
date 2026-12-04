/** Celular México: 10 dígitos nacionales → E.164 +52XXXXXXXXXX */

export function digitsOnly(raw) {
  return String(raw ?? '').replace(/\D/g, '');
}

export function validateMexicanMobile(raw) {
  let d = digitsOnly(raw);
  if (!d) {
    return { ok: false, error: 'Escribe tu número de WhatsApp (10 dígitos).' };
  }
  if (d.startsWith('52') && d.length === 12) {
    d = d.slice(2);
  } else if (d.startsWith('52') && d.length > 12) {
    d = d.slice(-10);
  }
  if (d.length !== 10) {
    return { ok: false, error: 'El celular debe tener 10 dígitos (sin clave de país).' };
  }
  if (!/^[1-9]\d{9}$/.test(d)) {
    return { ok: false, error: 'Escribe un celular válido de 10 dígitos.' };
  }
  return { ok: true, national: d, e164: `+52${d}` };
}

export function hasStoredPhone(perfil) {
  const t = String(perfil?.telefono ?? '').trim();
  return /^\+52\d{10}$/.test(t);
}

export function formatPhoneDisplay(e164) {
  const t = String(e164 ?? '').trim();
  const m = t.match(/^\+52(\d{10})$/);
  if (m) return `+52 ${m[1].slice(0, 3)} ${m[1].slice(3, 6)} ${m[1].slice(6)}`;
  return t;
}

export function waMeUrl(e164) {
  const d = digitsOnly(e164);
  if (d.length === 12 && d.startsWith('52')) return `https://wa.me/${d}`;
  if (d.length === 10) return `https://wa.me/52${d}`;
  return '';
}