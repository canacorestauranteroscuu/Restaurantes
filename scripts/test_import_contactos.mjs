import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  parseInputJson,
  normalizeEmail,
  normalizePhoneForImport,
  applyCapPerSocio,
  buildImportPlan,
  maskEmail,
  slugifyNombre,
} from './import_contactos_lib.mjs';

const SOCIO_A = '11111111-1111-4111-8111-111111111111';
const SOCIO_B = '22222222-2222-4222-8222-222222222222';

test('parseInputJson expande fila Notion con Miembro #1 y #2', () => {
  const rows = parseInputJson([
    {
      nombre: 'Fonda del Puente',
      slug: 'fonda-del-puente',
      'Miembro #1 nombre': 'Ana',
      'Miembro #1 email': 'ana@example.test',
      'Miembro #1 teléfono': '6141234567',
      'Miembro #2 nombre': 'Luis',
      'Miembro #2 email': 'luis@example.test',
    },
  ]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].posicion, 1);
  assert.equal(rows[0].email, 'ana@example.test');
  assert.equal(rows[1].posicion, 2);
  assert.equal(rows[0].socio_slug, 'fonda-del-puente');
});

test('parseInputJson acepta filas planas', () => {
  const rows = parseInputJson([
    { socio_slug: 'x', posicion: 1, nombre: 'A', email: 'a@x.test', telefono: '6141111111' },
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].socio_slug, 'x');
});

test('normalizeEmail y teléfono E.164', () => {
  assert.equal(normalizeEmail(' Ana@Mail.COM ').value, 'ana@mail.com');
  assert.equal(normalizeEmail('bad').ok, false);
  const ok = normalizePhoneForImport('614 987 6543');
  assert.equal(ok.e164, '+526149876543');
  assert.equal(normalizePhoneForImport('').missing, true);
  assert.equal(normalizePhoneForImport('123').ok, false);
});

test('applyCapPerSocio deja máximo 2 por socio', () => {
  const rows = [
    { _socio_key: 'a', posicion: 1 },
    { _socio_key: 'a', posicion: 2 },
    { _socio_key: 'a', posicion: 2 },
  ];
  const { kept, dropped } = applyCapPerSocio(rows);
  assert.equal(kept.length, 2);
  assert.equal(dropped.length, 1);
});

test('buildImportPlan insert update skip y avisos', () => {
  const socios = [
    { id: SOCIO_A, nombre: 'Fonda del Puente', slug: 'fonda-del-puente' },
    { id: SOCIO_B, nombre: 'Otro', slug: 'otro' },
  ];
  const existing = [
    {
      socio_id: SOCIO_A,
      posicion: 1,
      nombre: 'Viejo',
      email: 'ana@example.test',
      telefono: '+526141111111',
    },
  ];
  const parsed = parseInputJson([
    {
      slug: 'fonda-del-puente',
      'Miembro #1 nombre': 'Ana Nueva',
      'Miembro #1 email': 'ana@example.test',
      'Miembro #1 teléfono': '6141234567',
      'Miembro #2 nombre': 'Sin Tel',
      'Miembro #2 email': 'not-an-email',
    },
    {
      nombre: 'Desconocido',
      'Miembro #1 nombre': 'X',
      'Miembro #1 email': 'x@y.test',
    },
  ]);
  const plan = buildImportPlan(parsed, socios, existing);
  assert.equal(plan.updates.length, 1);
  assert.equal(plan.updates[0].nombre, 'Ana Nueva');
  assert.equal(plan.inserts.length, 0);
  assert.ok(plan.warnings.some((w) => w.kind === 'missing_phone'));
  assert.ok(plan.warnings.some((w) => w.kind === 'invalid_email'));
  assert.ok(plan.warnings.some((w) => w.kind === 'unmatched_socio'));
});

test('no actualiza filas con usuario vinculado y enmascara PII en reporte', () => {
  const socios = [{ id: SOCIO_A, nombre: 'Fonda', slug: 'fonda' }];
  const existing = [{
    socio_id: SOCIO_A,
    posicion: 1,
    nombre: 'Ana',
    email: 'ana@example.test',
    telefono: '+526141111111',
    auth_user_id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  }];
  const plan = buildImportPlan(
    parseInputJson([{ socio_slug: 'fonda', posicion: 1, nombre: 'Nueva', email: 'ana@example.test' }]),
    socios,
    existing,
  );
  assert.equal(plan.updates.length, 0);
  assert.equal(plan.skips.length, 1);
  assert.equal(plan.skips[0].reason, 'vinculado');
  assert.match(maskEmail('ana@example.test'), /\@example\.test$/);
});

test('slugifyNombre alinea por nombre', () => {
  assert.equal(slugifyNombre('Fonda del Puente'), 'fonda-del-puente');
  const socios = [{ id: SOCIO_B, nombre: 'Café México', slug: '' }];
  const plan = buildImportPlan(
    parseInputJson([{ socio_nombre: 'Cafe Mexico', posicion: 1, nombre: 'B', email: 'b@t.test' }]),
    socios,
    [],
  );
  assert.equal(plan.inserts.length, 1);
  assert.equal(plan.inserts[0].socio_id, SOCIO_B);
});