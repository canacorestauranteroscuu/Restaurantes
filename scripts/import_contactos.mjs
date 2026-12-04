#!/usr/bin/env node
/**
 * Importa roster Notion → public.socio_contactos (sin invitaciones).
 * Uso: node scripts/import_contactos.mjs [--dry-run] ruta/al/export.json
 * Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (nunca se imprime).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  parseInputJson,
  buildImportPlan,
  formatPlanReport,
} from './import_contactos_lib.mjs';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const fileArg = args.filter((a) => a !== '--dry-run')[0];

if (!fileArg) {
  console.error('Uso: node scripts/import_contactos.mjs [--dry-run] <archivo.json>');
  process.exit(1);
}

const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error('Defina SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en el entorno.');
  process.exit(1);
}

function restHeaders(prefer = '') {
  const h = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  };
  if (prefer) h.Prefer = prefer;
  return h;
}

async function fetchJson(path) {
  const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${path}`, {
    headers: restHeaders(),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Supabase ${res.status}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

async function upsertRows(rows) {
  if (!rows.length) return;
  const payload = rows.map(({ socio_id, posicion, nombre, email, telefono }) => ({
    socio_id,
    posicion,
    nombre,
    email,
    telefono,
  }));
  const res = await fetch(
    `${url.replace(/\/$/, '')}/rest/v1/socio_contactos?on_conflict=socio_id,posicion`,
    {
      method: 'POST',
      headers: restHeaders('resolution=merge-duplicates,return=minimal'),
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Upsert falló ${res.status}: ${body.slice(0, 300)}`);
  }
}

async function main() {
  const jsonPath = resolve(fileArg);
  const raw = JSON.parse(readFileSync(jsonPath, 'utf8'));
  const parsed = parseInputJson(raw);

  const socios = await fetchJson('socios?select=id,nombre,slug');
  const existing = await fetchJson(
    'socio_contactos?select=socio_id,posicion,nombre,email,telefono,auth_user_id',
  );

  const plan = buildImportPlan(parsed, socios, existing);
  console.log(formatPlanReport(plan, { dryRun }));

  if (!dryRun) {
    await upsertRows([...plan.inserts, ...plan.updates]);
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});