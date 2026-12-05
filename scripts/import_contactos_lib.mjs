import { validateMexicanMobile } from '../site/assets/portal/phone.mjs';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function maskEmail(email) {
  const e = String(email ?? '').trim();
  const at = e.indexOf('@');
  if (at <= 0) return '***';
  const user = e.slice(0, at);
  const domain = e.slice(at + 1);
  const maskedUser = user.length <= 2 ? `${user[0] || '*'}*` : `${user.slice(0, 2)}***`;
  return `${maskedUser}@${domain}`;
}

export function maskPhone(telefono) {
  const e164 = telefono == null ? '' : String(telefono);
  const digits = e164.replace(/\D/g, '');
  if (digits.length < 4) return '—';
  return `***${digits.slice(-4)}`;
}

export function slugifyNombre(nombre) {
  return String(nombre ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function pickField(obj, keys) {
  for (const key of keys) {
    if (obj == null) break;
    if (Object.prototype.hasOwnProperty.call(obj, key) && obj[key] != null && String(obj[key]).trim() !== '') {
      return obj[key];
    }
  }
  return '';
}

function isFlatContactRow(row) {
  return row && (row.posicion != null || row.posición != null);
}

/**
 * Expande export Notion «Directorio de empresas (2026)» o acepta filas planas.
 */
export function parseInputJson(data) {
  let rows = data;
  if (data && !Array.isArray(data) && Array.isArray(data.records)) {
    rows = data.records;
  }
  if (data && !Array.isArray(data) && Array.isArray(data.rows)) {
    rows = data.rows;
  }
  if (!Array.isArray(rows)) {
    throw new Error('El JSON debe ser un arreglo o un objeto con records/rows');
  }

  const out = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue;
    if (isFlatContactRow(raw)) {
      out.push(normalizeRawContactRow(raw));
      continue;
    }
    const socioSlug = pickField(raw, ['socio_slug', 'slug', 'Slug', 'URL slug']);
    const socioNombre = pickField(raw, ['socio_nombre', 'nombre', 'Nombre', 'Restaurante', 'Empresa', 'name']);
    for (const pos of [1, 2]) {
      const prefix = `Miembro #${pos}`;
      const nombre = pickField(raw, [
        `${prefix} nombre`,
        `${prefix} Nombre`,
        `miembro_${pos}_nombre`,
        `miembro${pos}_nombre`,
      ]);
      const email = pickField(raw, [
        `${prefix} email`,
        `${prefix} Email`,
        `miembro_${pos}_email`,
      ]);
      const telefono = pickField(raw, [
        `${prefix} phone`,
        `${prefix} teléfono`,
        `${prefix} telefono`,
        `${prefix} Teléfono`,
        `miembro_${pos}_telefono`,
        `miembro_${pos}_phone`,
      ]);
      if (!nombre && !email && !telefono) continue;
      out.push({
        socio_id: pickField(raw, ['socio_id']),
        socio_slug: socioSlug,
        socio_nombre: socioNombre,
        posicion: pos,
        nombre: String(nombre || '').trim(),
        email: String(email || '').trim(),
        telefono: telefono == null || telefono === '' ? null : String(telefono).trim(),
      });
    }
  }
  return out;
}

function normalizeRawContactRow(raw) {
  const pos = Number(raw.posicion ?? raw.posición);
  return {
    socio_id: pickField(raw, ['socio_id']),
    socio_slug: pickField(raw, ['socio_slug', 'slug']),
    socio_nombre: pickField(raw, ['socio_nombre', 'nombre_socio', 'restaurante']),
    posicion: pos,
    nombre: String(pickField(raw, ['nombre']) || '').trim(),
    email: String(pickField(raw, ['email']) || '').trim(),
    telefono: raw.telefono == null || raw.telefono === '' ? null : String(raw.telefono).trim(),
  };
}

export function normalizeEmail(email) {
  const e = String(email ?? '').trim().toLowerCase();
  if (!e) return { ok: false, error: 'falta correo', value: null };
  if (!EMAIL_RE.test(e)) return { ok: false, error: 'correo inválido', value: e };
  return { ok: true, value: e };
}

export function normalizePhoneForImport(telefono) {
  if (telefono == null || String(telefono).trim() === '') {
    return { ok: true, missing: true, e164: null };
  }
  const checked = validateMexicanMobile(telefono);
  if (!checked.ok) {
    return { ok: false, missing: false, error: checked.error, e164: null };
  }
  return { ok: true, missing: false, e164: checked.e164 };
}

/** Máximo 2 filas por socio; prioridad posición 1 luego 2. */
export function applyCapPerSocio(rows) {
  const bySocio = new Map();
  for (const row of rows) {
    const key = row._socio_key ?? row.socio_id ?? row.socio_slug ?? row.socio_nombre ?? '?';
    if (!bySocio.has(key)) bySocio.set(key, []);
    bySocio.get(key).push(row);
  }
  const kept = [];
  const dropped = [];
  for (const [key, list] of bySocio) {
    const sorted = [...list].sort((a, b) => Number(a.posicion) - Number(b.posicion));
    for (let i = 0; i < sorted.length; i += 1) {
      if (i < 2 && [1, 2].includes(Number(sorted[i].posicion))) {
        kept.push(sorted[i]);
      } else {
        dropped.push({ socio_key: key, row: sorted[i], reason: i >= 2 ? 'más de 2 contactos' : 'posición debe ser 1 o 2' });
      }
    }
  }
  return { kept, dropped };
}

export function indexSocios(socios) {
  const byId = new Map();
  const bySlug = new Map();
  const byNombre = new Map();
  for (const s of socios) {
    byId.set(s.id, s);
    if (s.slug) bySlug.set(String(s.slug).toLowerCase(), s);
    const slugFromNombre = slugifyNombre(s.nombre);
    if (slugFromNombre) bySlug.set(slugFromNombre, s);
    byNombre.set(String(s.nombre).trim().toLowerCase(), s);
  }
  return { byId, bySlug, byNombre };
}

export function resolveSocio(row, indexes) {
  if (row.socio_id && indexes.byId.has(row.socio_id)) {
    return { socio: indexes.byId.get(row.socio_id), key: row.socio_id };
  }
  const slug = String(row.socio_slug || '').trim().toLowerCase();
  if (slug && indexes.bySlug.has(slug)) {
    const socio = indexes.bySlug.get(slug);
    return { socio, key: socio.id };
  }
  const slugNom = slugifyNombre(row.socio_nombre);
  if (slugNom && indexes.bySlug.has(slugNom)) {
    const socio = indexes.bySlug.get(slugNom);
    return { socio, key: socio.id };
  }
  const nom = String(row.socio_nombre || '').trim().toLowerCase();
  if (nom && indexes.byNombre.has(nom)) {
    const socio = indexes.byNombre.get(nom);
    return { socio, key: socio.id };
  }
  return { socio: null, key: null };
}

function contactKey(socioId, posicion) {
  return `${socioId}|${posicion}`;
}

function samePayload(a, b) {
  return a.nombre === b.nombre && a.email === b.email && a.telefono === b.telefono;
}

/**
 * @param {object[]} parsedRows - from parseInputJson
 * @param {object[]} socios - { id, nombre, slug }
 * @param {object[]} existing - { socio_id, posicion, nombre, email, telefono, auth_user_id? }
 */
export function buildImportPlan(parsedRows, socios, existing) {
  const indexes = indexSocios(socios);
  const existingMap = new Map();
  for (const e of existing) {
    existingMap.set(contactKey(e.socio_id, e.posicion), {
      nombre: String(e.nombre || '').trim(),
      email: String(e.email || '').trim().toLowerCase(),
      telefono: e.telefono == null ? null : String(e.telefono),
      authUserId: e.auth_user_id || null,
    });
  }

  const warnings = [];
  const resolved = [];

  for (const raw of parsedRows) {
    const pos = Number(raw.posicion);
    if (![1, 2].includes(pos)) {
      warnings.push({ kind: 'invalid_posicion', row: raw, message: `posición ${raw.posicion}` });
      continue;
    }
    const { socio, key } = resolveSocio(raw, indexes);
    if (!socio) {
      warnings.push({
        kind: 'unmatched_socio',
        row: raw,
        message: raw.socio_nombre || raw.socio_slug || raw.socio_id || '(sin clave)',
      });
      continue;
    }

    const emailN = normalizeEmail(raw.email);
    if (!emailN.ok) {
      warnings.push({ kind: 'invalid_email', socio: socio.nombre, posicion: pos, message: emailN.error, row: raw });
    }
    const phoneN = normalizePhoneForImport(raw.telefono);
    if (!phoneN.ok) {
      warnings.push({ kind: 'invalid_phone', socio: socio.nombre, posicion: pos, message: phoneN.error, row: raw });
    }
    if (phoneN.missing) {
      warnings.push({ kind: 'missing_phone', socio: socio.nombre, posicion: pos, row: raw });
    }

    if (!emailN.ok) continue;

    resolved.push({
      _socio_key: key,
      socio_id: socio.id,
      socio_label: socio.nombre,
      posicion: pos,
      nombre: raw.nombre || raw.email.split('@')[0],
      email: emailN.value,
      telefono: phoneN.ok && !phoneN.missing ? phoneN.e164 : null,
    });
  }

  const { kept, dropped } = applyCapPerSocio(resolved);
  for (const d of dropped) {
    warnings.push({
      kind: 'capped',
      socio: d.row.socio_label,
      posicion: d.row.posicion,
      message: d.reason,
    });
  }

  const inserts = [];
  const updates = [];
  const skips = [];

  for (const row of kept) {
    const ex = existingMap.get(contactKey(row.socio_id, row.posicion));
    const payload = {
      socio_id: row.socio_id,
      posicion: row.posicion,
      nombre: row.nombre,
      email: row.email,
      telefono: row.telefono,
    };
    if (!ex) {
      inserts.push({ ...payload, socio_label: row.socio_label });
      continue;
    }
    if (ex.authUserId) {
      skips.push({
        ...payload,
        socio_label: row.socio_label,
        reason: 'vinculado',
      });
      continue;
    }
    if (samePayload(ex, payload)) {
      skips.push({ ...payload, socio_label: row.socio_label });
      continue;
    }
    updates.push({
      ...payload,
      socio_label: row.socio_label,
      before: ex,
    });
  }

  return { inserts, updates, skips, warnings };
}

export function formatPlanReport(plan, { dryRun }) {
  const lines = [];
  lines.push(dryRun ? 'Modo simulación (--dry-run); no se escribió en la base.' : 'Importación aplicada.');
  lines.push(`INSERT: ${plan.inserts.length}  UPDATE: ${plan.updates.length}  SKIP: ${plan.skips.length}  AVISOS: ${plan.warnings.length}`);
  for (const row of plan.inserts) {
    lines.push(`INSERT  ${row.socio_label}  #${row.posicion}  ${maskEmail(row.email)}  tel=${maskPhone(row.telefono)}`);
  }
  for (const row of plan.updates) {
    lines.push(
      `UPDATE  ${row.socio_label}  #${row.posicion}  ${maskEmail(row.email)}  `
      + `tel ${maskPhone(row.before.telefono)} → ${maskPhone(row.telefono)}`,
    );
  }
  for (const row of plan.skips) {
    const why = row.reason === 'vinculado' ? 'usuario vinculado' : 'sin cambios';
    lines.push(`SKIP    ${row.socio_label}  #${row.posicion}  ${maskEmail(row.email)}  (${why})`);
  }
  for (const w of plan.warnings) {
    const where = w.socio ? `${w.socio} #${w.posicion ?? '?'}` : w.message;
    lines.push(`WARN    ${w.kind}  ${where}  ${w.message ?? ''}`.trim());
  }
  return lines.join('\n');
}