import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createPortalApi, normalizeEvento, safeDownloadUrl, uploadOptions } from '../site/assets/portal/api.mjs';
import { fechaCivilChihuahua, formatoHoraEvento, tipoEventoDesdeHorario } from '../site/assets/portal/eventos.mjs';
import {
  mapAuthError,
  mapRpcError,
  motivoNecesario,
  SEND_CODE_FAILURE_MESSAGE,
} from '../site/assets/portal/errors.mjs';
import { directorioFichaHref } from '../site/assets/portal/helpers.mjs';
import { hoyChihuahua, montoEsperado, tipoMembresia } from '../site/assets/portal/money.mjs';
import {
  comprobantePath,
  parseMonto,
  validateAnio,
  validateCode,
  normalizeLoginCodeInput,
  validateComprobante,
  validateEmail,
  validateFechaPago,
  validatePassword,
} from '../site/assets/portal/validate.mjs';
import { parseCodeDeepLink } from '../site/assets/portal/deepLink.mjs';
import { formatFechaPickerLabel } from '../site/assets/portal/dateInput.mjs';
import {
  eventoDraftFromEvento,
  eventoFormDraftAfterDelete,
  shouldClearEventoFormDraftOnLeave,
  reloadEventosCalendar,
} from '../site/assets/portal/eventoForm.mjs';
import { revisionQueueIntro } from '../site/assets/portal/revisionCopy.mjs';
import { PASSWORD_REQUIREMENTS_HINT } from '../site/assets/portal/validate.mjs';
import { applyPortalBodyAttrs, parsePortalBodyOpenTag } from '../site/assets/portal/bodySync.mjs';
import { captureDecideDrafts, escapeHtml, renderPortal, textoEsperado } from '../site/assets/portal/view.mjs';
import {
  estadoMembresiaAnio,
  historialRenovacionMeta,
  shouldShowHistorialFecha,
} from '../site/assets/portal/membership.mjs';
import {
  canAccessRoute,
  normalizeRoute,
  parseHash,
  showSocio,
} from '../site/assets/portal/routes.mjs';
import {
  validateMexicanMobile,
  hasStoredPhone,
  waMeUrl,
} from '../site/assets/portal/phone.mjs';
import {
  esMesaDirectiva,
  canEditEventos,
  canManageUsuarios,
  portalTierFromRoles,
  portalTierRoleLocked,
} from '../site/assets/portal/helpers.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOCIO = '11111111-1111-4111-8111-111111111111';
const OTHER = '44444444-4444-4444-8444-444444444444';
const ORIGIN = 'https://lynbusuqmexsehpvaqev.supabase.co';

test('la cuota prorratea como el servidor', () => {
  const meses = [1200, 1100, 1000, 900, 800, 700, 600, 500, 400, 300, 200, 100];
  meses.forEach((esperado, index) => {
    const fecha = `2027-${String(index + 1).padStart(2, '0')}-15`;
    assert.equal(montoEsperado({ cuota: 1200, tipo: 'alta', fecha, anio: 2027 }), esperado, fecha);
  });
  assert.equal(montoEsperado({ cuota: 1000, tipo: 'alta', fecha: '2027-02-01', anio: 2027 }), 916.67);
  assert.equal(
    montoEsperado({ cuota: '1200.00', tipo: 'renovacion', fecha: '2026-12-15', anio: 2027 }),
    1200
  );
  assert.equal(montoEsperado({ cuota: 1200, tipo: 'alta', fecha: '2026-12-15', anio: 2027 }), 1200);
});

test('el tipo sigue la historia y el socio base', () => {
  assert.equal(tipoMembresia({ esSocioBase: true, anio: 2027 }), 'renovacion');
  assert.equal(tipoMembresia({
    esSocioBase: false,
    anio: 2027,
    membresias: [{ anio: 2026, estado: 'activa' }],
  }), 'renovacion');
  assert.equal(tipoMembresia({
    esSocioBase: false,
    anio: 2027,
    renovaciones: [{ anio: 2026, estado: 'aprobada' }],
  }), 'renovacion');
  assert.equal(tipoMembresia({
    esSocioBase: false,
    anio: 2027,
    renovaciones: [{ anio: 2026, estado: 'rechazada' }],
    membresias: [{ anio: 2027, estado: 'activa' }],
  }), 'alta');
});

test('la fecha no puede ser futura y el año es el de la fecha o el siguiente', () => {
  assert.equal(hoyChihuahua(new Date('2026-11-20T05:30:00Z')), '2026-11-19');
  assert.equal(hoyChihuahua(new Date('2026-11-20T06:30:00Z')), '2026-11-20');
  assert.equal(validateFechaPago('2026-11-20', '2026-11-19').ok, false);
  assert.equal(validateFechaPago('2026-11-19', '2026-11-19').ok, true);
  assert.equal(validateFechaPago('2025-12-31', '2026-11-19').ok, false);
  assert.equal(validateAnio(2028, '2026-11-19').ok, false);
  assert.equal(validateAnio(2027, '2026-11-19').ok, true);
  assert.equal(validateAnio(2026, '2026-11-19').ok, true);
});

test('el comprobante y la contraseña se validan antes de salir del navegador', () => {
  const diez = 10 * 1024 * 1024;
  assert.equal(validateComprobante({ name: 'a.pdf', size: diez + 1, type: 'application/pdf' }).ok, false);
  assert.equal(validateComprobante({ name: 'a.exe', size: 20, type: 'application/octet-stream' }).ok, false);
  assert.equal(validateComprobante({ name: 'a.pdf', size: 20, type: 'text/html' }).ok, false);
  const ok = validateComprobante({ name: 'foto.JPEG', size: diez, type: 'image/jpeg' });
  assert.equal(ok.ok, true);
  assert.equal(ok.ext, 'jpg');
  assert.equal(validateComprobante({ name: 'a.pdf', size: 20, type: '' }).ok, true);
  assert.match(validatePassword('corta1A!').error, /10 caracteres/);
  assert.match(validatePassword('abcdefghij1!').error, /mayúscula/);
  assert.match(validatePassword('ABCDEFGHIJ1!').error, /minúscula/);
  assert.match(validatePassword('Abcdefghij!').error, /dígito/);
  assert.match(validatePassword('Abcdefghij1').error, /símbolo/);
  assert.equal(validatePassword('Abcdefghij1!').ok, true);
  assert.equal(parseMonto('1,200.50').value, 1200.5);
  assert.equal(parseMonto('1200,5').value, 1200.5);
  assert.equal(parseMonto('12.345').ok, false);
  assert.equal(parseMonto('-1').ok, false);
  assert.equal(validateEmail('  Socio@Example.Test ').email, 'socio@example.test');
  assert.equal(validateCode('12345').ok, false);
  assert.equal(validateCode('123456').ok, true);
});

test('los errores de acceso no dicen si el correo existe', () => {
  const notFound = mapAuthError({ error_code: 'user_not_found', message: 'User not found' }, 'send');
  const otpDisabled = mapAuthError({
    status: 422,
    message: 'Signups not allowed for otp',
    error_code: 'signup_disabled',
  }, 'send');
  assert.equal(notFound, SEND_CODE_FAILURE_MESSAGE);
  assert.equal(otpDisabled, SEND_CODE_FAILURE_MESSAGE);
  assert.doesNotMatch(notFound, /Ya tienes una invitación/);
  assert.doesNotMatch(otpDisabled, /Ya tienes una invitación/);
  assert.doesNotMatch(notFound, /no existe|not found/i);
  assert.match(mapAuthError({ error_code: 'over_request_rate_limit', message: 'too many' }, 'send'), /Demasiados intentos/);
  assert.match(mapAuthError({ code: 'otp_expired', message: 'Token has expired or is invalid' }, 'verify'), /venció/);
  assert.match(mapAuthError({ message: 'Token is invalid' }, 'verify'), /no coincide/);
  assert.match(mapAuthError({ message: 'weak password' }, 'password'), /10 caracteres/);
  assert.match(mapAuthError({ message: 'network down' }, 'send'), /Intenta de nuevo/);
});

test('los errores del RPC se traducen y el motivo sale cuando el servidor lo pide', () => {
  const cases = [
    ['no puede aprobar su propia renovacion', /otro firmante/, false],
    ['no puede rechazar su propia renovacion', /otro firmante/, false],
    ['ya hay una renovacion aprobada para ese año', /ya tiene una renovación/, false],
    ['fecha_pago no puede ser futura', /Chihuahua/, false],
    ['la diferencia de monto requiere motivo', /motivo/, true],
    ['rechazo requiere motivo', /motivo/, true],
    ['monto invalido', /2 decimales/, false],
    ['solo tesorero o presidente pueden aprobar', /no aprobar/, false],
    ['la renovacion no esta pendiente', /ya no está pendiente/, false],
    ['renovacion no encontrada', /No encontramos/, false],
    ['no hay cuota_anual para 2027', /cuota configurada/, false],
    ['no autorizado', /permiso/, false],
  ];
  for (const [message, pattern, needsMotivo] of cases) {
    const mapped = mapRpcError({ message });
    assert.match(mapped.message, pattern, message);
    assert.equal(mapped.needsMotivo, needsMotivo, message);
  }
  assert.match(mapRpcError({ message: 'unexpected' }).message, /Intenta de nuevo/);
  assert.equal(motivoNecesario({ reportado: 100, esperado: 1200, fechaOriginal: '2026-11-01', fechaNueva: '2026-11-01' }), true);
  assert.equal(motivoNecesario({
    reportado: 1200,
    esperado: 1200,
    fechaOriginal: '2026-11-01',
    fechaNueva: '2026-12-01',
    esperadoNuevo: 100,
  }), true);
  assert.equal(motivoNecesario({
    reportado: 1200,
    esperado: 1200,
    fechaOriginal: '2026-11-01',
    fechaNueva: '2026-11-02',
    esperadoNuevo: 1200,
    override: '',
  }), false);
});

test('el aviso inserta la fila y sube con upsert false', async () => {
  const calls = [];
  let n = 0;
  const ids = [
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  ];
  const client = {
    auth: {},
    from(table) {
      const q = {
        insert(row) {
          calls.push(['insert', table, row]);
          q.row = row;
          return q;
        },
        select() { return q; },
        single() { return Promise.resolve({ data: { id: q.row.id }, error: null }); },
      };
      return q;
    },
    storage: {
      from(bucket) {
        return {
          upload(path, file, options) {
            calls.push(['upload', bucket, path, options, file]);
            return Promise.resolve({ error: null });
          },
        };
      },
    },
  };
  const api = createPortalApi(client, { randomUUID: () => ids[n++] });
  const file = { name: 'ticket.jpeg', size: 1200, type: 'image/jpeg' };
  const result = await api.reportarPago({
    socioId: SOCIO,
    fecha: '2026-11-19',
    anio: 2027,
    monto: '1200',
    metodo: 'transferencia',
    file,
    hoy: '2026-11-19',
  });
  assert.equal(result.ok, true);
  const inserted = calls[0][2];
  assert.equal(inserted.socio_id, SOCIO);
  assert.equal(Object.hasOwn(inserted, 'tipo'), false);
  assert.equal(Object.hasOwn(inserted, 'estado'), false);
  assert.equal(inserted.comprobante_path, comprobantePath({
    socioId: SOCIO,
    renovacionId: ids[0],
    ext: 'jpg',
    fileId: ids[1],
  }));
  assert.deepEqual(calls[1][3], uploadOptions('image/jpeg'));
  assert.equal(calls[1][3].upsert, false);
  assert.equal(calls[1][2], inserted.comprobante_path);

  client.storage.from = () => ({
    upload: () => Promise.resolve({ error: { message: 'no' } }),
  });
  n = 0;
  const failed = await api.reportarPago({
    socioId: SOCIO,
    fecha: '2026-11-19',
    anio: 2027,
    monto: '1200',
    file,
    hoy: '2026-11-19',
  });
  assert.equal(failed.ok, false);
  assert.match(failed.message, /otro aviso/);
});

test('el codigo sale con shouldCreateUser false y la sesion se cierra', async () => {
  const seen = [];
  const client = {
    auth: {
      signInWithOtp: async (args) => { seen.push(args); return { error: null }; },
      verifyOtp: async (args) => { seen.push(args); return { error: null }; },
      signOut: async () => { seen.push('out'); return { error: null }; },
      updateUser: async (args) => { seen.push(args); return { error: null }; },
    },
  };
  const api = createPortalApi(client);
  const sent = await api.sendCode(' Socio@Example.Test ');
  assert.equal(sent.ok, true);
  assert.equal(seen[0].options.shouldCreateUser, false);
  const verified = await api.verifyCode(sent.email, '123456');
  assert.equal(verified.ok, true);
  assert.equal(seen[1].type, 'email');
  assert.equal((await api.signOut()).ok, true);
  assert.equal(seen[2], 'out');
  assert.equal((await api.setPassword('Abcdefghij1!')).ok, true);
  assert.equal((await api.setPassword('corta')).ok, false);
});

test('verifyCode usa un solo verifyOtp type email', async () => {
  const seen = [];
  const client = {
    auth: {
      verifyOtp: async (args) => {
        seen.push(args);
        return { error: null };
      },
    },
  };
  const api = createPortalApi(client);
  const ok = await api.verifyCode('socio@example.test', '123456');
  assert.equal(ok.ok, true);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].type, 'email');

  const failSeen = [];
  const failClient = {
    auth: {
      verifyOtp: async (args) => {
        failSeen.push(args);
        return { error: { message: 'Token is invalid' } };
      },
    },
  };
  const failed = await createPortalApi(failClient).verifyCode('socio@example.test', '123456');
  assert.equal(failed.ok, false);
  assert.match(failed.message, /no coincide/);
  assert.equal(failSeen.length, 1);
});

test('el login muestra Ya tengo un código y no llama sendCode en esa ruta', () => {
  const login = renderPortal({ screen: 'login' });
  assert.match(login, /Ya tengo un código/);
  assert.match(login, /id="have-code"/);
  const app = readFileSync(join(root, 'site/assets/portal/app.mjs'), 'utf8');
  const haveCodeBlock = app.slice(app.indexOf("btn.id === 'have-code'"), app.indexOf("btn.id === 'change-email'"));
  assert.match(haveCodeBlock, /validateEmail/);
  assert.match(haveCodeBlock, /codePrompt = 'invite'/);
  assert.doesNotMatch(haveCodeBlock, /sendCode/);
  assert.doesNotMatch(haveCodeBlock, /startTimer/);
});

test('la cola marca el pago propio y solo abre https del proyecto', async () => {
  const created = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
  const row = {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    socio_id: SOCIO,
    anio: 2027,
    fecha_pago: '2026-11-01',
    monto_reportado: 1200,
    monto_esperado: null,
    estado: 'pendiente',
    metodo: 'transferencia',
    comprobante_path: `${SOCIO}/cccccccc-cccc-4ccc-8ccc-cccccccccccc/comprobante-x.pdf`,
    created_at: created,
    socios: { nombre: 'Fonda del Puente', es_socio_base: true },
  };
  const client = {
    auth: {
      getUser: async () => ({ data: { user: { id: 'user-1', email: 'socio@example.test' } }, error: null }),
    },
    from(table) {
      const data = {
        usuario_roles: [{ rol: 'tesorero' }, { rol: 'socio' }],
        cuentas_socio: [{ socio_id: SOCIO, socios: { id: SOCIO, nombre: 'Fonda del Puente', es_socio_base: true } }],
        membresias: [{ socio_id: SOCIO, anio: 2026, estado: 'activa' }],
        renovaciones: [row],
        cuota_anual: [{ anio: 2027, monto: 1200 }],
      }[table] || [];
      const q = {
        select() { return q; },
        eq() { return q; },
        in() { return q; },
        order() { return q; },
        then(resolve, reject) { return Promise.resolve({ data, error: null }).then(resolve, reject); },
      };
      return q;
    },
    rpc() { return Promise.resolve({ data: 1200, error: null }); },
    storage: {
      from() {
        return {
          createSignedUrl(path, seconds, options) {
            signed += 1;
            assert.equal(seconds, 120);
            assert.equal(options.download, true);
            return Promise.resolve({
              data: { signedUrl: `${ORIGIN}/storage/v1/object/sign/${path}?token=abc` },
              error: null,
            });
          },
        };
      },
    },
  };
  let signed = 0;
  const api = createPortalApi(client, { allowedOrigin: ORIGIN });
  const home = await api.loadHome();
  assert.equal(signed, 0);
  assert.equal(home.puedeAprobar, true);
  assert.equal(home.pendientes[0].esPropio, true);
  assert.equal(home.pendientes[0].horas24, true);
  assert.equal(home.pendientes[0].comprobanteUrl, undefined);
  const file = await api.comprobanteFirmado(home.pendientes[0].path);
  assert.equal(signed, 1);
  assert.equal(file.ok, true);
  assert.equal(file.url.startsWith(`${ORIGIN}/`), true);
  const again = await api.comprobanteFirmado(home.pendientes[0].path);
  assert.equal(signed, 2);
  assert.equal(again.ok, true);
  assert.equal(safeDownloadUrl('javascript:alert(1)', ORIGIN), '');
  assert.equal(safeDownloadUrl('http://lynbusuqmexsehpvaqev.supabase.co/a', ORIGIN), '');
  assert.equal(safeDownloadUrl('https://otro.supabase.co/a', ORIGIN), '');
  assert.equal(OTHER === SOCIO, false);
});

test('las pantallas escapan el texto y respetan quien puede decidir', () => {
  assert.equal(escapeHtml(`<img src=x onerror=alert(1)>`), '&lt;img src=x onerror=alert(1)&gt;');
  const socio = renderPortal({
    screen: 'app',
    route: { section: 'cuotas', sub: '', sheet: null },
    userEmail: 'socio@example.test',
    roles: ['socio'],
    socios: [{ id: SOCIO, nombre: 'Fonda <Puente>', esSocioBase: false, slug: 'fonda-puente' }],
    membresias: [{ socioId: SOCIO, anio: 2026, estado: 'activa' }],
    renovaciones: [{
      id: '1', socioId: SOCIO, anio: 2027, fecha: '2026-11-01', reportado: 100,
      esperado: 200, estado: 'rechazada', motivoRechazo: 'falta <dato>',
    }],
    hoy: '2026-11-19',
    fecha: '2026-11-19',
    anio: 2027,
    staff: false,
  });
  assert.match(socio, /Fonda &lt;Puente&gt;/);
  assert.match(socio, /falta &lt;dato&gt;/);
  assert.match(socio, /Reportar pago/);
  assert.match(socio, /Al día/);
  assert.doesNotMatch(socio, /value="aprobar"/);

  const propio = renderPortal({
    screen: 'app',
    route: { section: 'revision', sub: '', sheet: null },
    userEmail: 'tesorero@example.test',
    roles: ['tesorero'],
    socios: [{ id: SOCIO, nombre: 'Fonda del Puente', esSocioBase: true }],
    membresias: [],
    renovaciones: [],
    hoy: '2026-11-19',
    staff: true,
    puedeAprobar: true,
    pendientes: [{
      id: 'p1', socioId: SOCIO, socioNombre: 'Fonda del Puente', esSocioBase: true,
      esPropio: true, horas24: true, anio: 2027, fecha: '2026-11-01', reportado: 1200,
      esperadoServidor: 1200, path: `${SOCIO}/a.pdf`,
    }],
  });
  assert.match(propio, /otro firmante/);
  assert.match(propio, /Lleva más de 24 horas/);
  assert.match(propio, /Descargar comprobante/);
  assert.match(propio, /data-comprobante-path="/);
  assert.doesNotMatch(propio, /<a href=/);
  assert.doesNotMatch(propio, /value="aprobar"/);

  const lectura = renderPortal({
    screen: 'app',
    route: { section: 'revision', sub: '', sheet: null },
    userEmail: 'lectura@example.test',
    roles: ['admin_lectura'],
    socios: [],
    hoy: '2026-11-19',
    staff: true,
    puedeAprobar: false,
    pendientes: [{
      id: 'p2', socioId: OTHER, socioNombre: 'Cocina Norte', esSocioBase: false,
      esPropio: false, horas24: false, anio: 2027, fecha: '2026-11-01', reportado: 1200,
      esperadoServidor: 1200, comprobanteUrl: '',
    }],
  });
  assert.match(lectura, /Puedes consultar la cola/);
  assert.doesNotMatch(lectura, /value="aprobar"/);
  assert.match(renderPortal({ screen: 'login' }), /Enviar código/);
  assert.match(renderPortal({ screen: 'login' }), /Ya tengo un código/);
  assert.match(renderPortal({ screen: 'code', email: 'a@example.test', secondsLeft: 30 }), /Reenviar código/);
  assert.match(renderPortal({ screen: 'code', email: 'a@example.test', codePrompt: 'invite' }), /correo de invitación/);
  assert.doesNotMatch(renderPortal({ screen: 'code', email: 'a@example.test', codePrompt: 'invite' }), /te enviamos un código/);
  const fallo = renderPortal({ screen: 'load-error', error: 'No pudimos cargar tu información.', busy: false });
  assert.match(fallo, /Reintentar/);
  assert.match(fallo, /No pudimos cargar tu información/);
  assert.doesNotMatch(fallo, /Abriendo tu sesión/);
  assert.doesNotMatch(fallo, /disabled/);
});

test('un error al cargar no se propaga y el comprobante se firma al pedirlo', async () => {
  const client = {
    auth: { getUser: async () => ({ data: { user: { id: 'user-1', email: 'a@example.test' } }, error: null }) },
    from() {
      const q = {
        select() { return q; },
        eq() { return q; },
        in() { return q; },
        order() { return q; },
        then(resolve, reject) {
          return Promise.resolve({ data: null, error: { message: 'permission denied' } }).then(resolve, reject);
        },
      };
      return q;
    },
    storage: { from() { return { createSignedUrl() { throw new Error('no debía firmarse'); } }; } },
  };
  const home = await createPortalApi(client, { allowedOrigin: ORIGIN }).loadHome();
  assert.equal(home.ok, false);
  assert.match(home.message, /No pudimos cargar/);
});

test('la corrección del tesorero sobrevive al redibujado', () => {
  const root = {
    querySelectorAll(sel) {
      assert.equal(sel, 'form.decide-form');
      return [{
        dataset: { id: 'p2' },
        elements: {
          fecha: { value: '2026-10-20' },
          override: { value: '900' },
          motivo: { value: 'Cuota de octubre' },
        },
      }];
    },
  };
  const drafts = captureDecideDrafts(root, {});
  assert.deepEqual(drafts.p2, { fecha: '2026-10-20', override: '900', motivo: 'Cuota de octubre' });
  const html = renderPortal({
    screen: 'app',
    route: { section: 'revision', sub: '', sheet: null, query: new URLSearchParams() },
    userEmail: 'tesorero@example.test',
    roles: ['tesorero'],
    socios: [],
    hoy: '2026-11-19',
    staff: true,
    puedeAprobar: true,
    selId: 'p2',
    adminError: 'Ese cambio de monto necesita un motivo.',
    drafts,
    pendientes: [{
      id: 'p2', socioId: OTHER, socioNombre: 'Cocina Norte', esSocioBase: false,
      esPropio: false, horas24: false, anio: 2027, fecha: '2026-11-02', reportado: 1200,
      esperadoServidor: 1200, path: `${OTHER}/b.pdf`,
    }],
  });
  assert.match(html, /data-fecha="2026-11-02"/);
  assert.match(html, /value="2026-10-20"/);
  assert.match(html, /value="900"/);
  assert.match(html, /Cuota de octubre/);
  assert.match(html, /decide-inline-error[\s\S]*necesita un motivo/);
  assert.doesNotMatch(html.split('decide-form')[0], /decide-inline-error/);
});

test('el deep link paso=codigo abre invitación sin sendCode', () => {
  const ok = parseCodeDeepLink(new URLSearchParams('paso=codigo&email=socio%40example.test'));
  assert.deepEqual(ok, { ok: true, email: 'socio@example.test', strip: true });

  const badEmail = parseCodeDeepLink(new URLSearchParams('paso=codigo&email=no-es-correo'));
  assert.equal(badEmail.ok, false);
  assert.equal(badEmail.strip, true);
  assert.equal(badEmail.invalidEmail, true);

  const missing = parseCodeDeepLink(new URLSearchParams('paso=codigo'));
  assert.equal(missing.ok, false);
  assert.equal(missing.strip, true);

  const other = parseCodeDeepLink(new URLSearchParams('paso=login&email=a%40b.co'));
  assert.equal(other.ok, false);
  assert.equal(other.strip, false);

  const app = readFileSync(join(root, 'site/assets/portal/app.mjs'), 'utf8');
  assert.match(app, /parseCodeDeepLink/);
  assert.match(app, /stripCodeDeepLinkFromHistory/);
  assert.match(app, /applyInviteCodeDeepLink/);
  const bootBlock = app.slice(app.indexOf('async function boot'), app.indexOf('function socioById'));
  assert.match(bootBlock, /applyInviteCodeDeepLink\(deep\)/);
  assert.doesNotMatch(bootBlock, /sendCode/);
  const stripAt = bootBlock.indexOf('stripCodeDeepLinkFromHistory');
  const sessionAt = bootBlock.indexOf('getSession');
  assert.ok(stripAt > -1 && sessionAt > -1 && stripAt < sessionAt);
  const inviteFn = app.slice(app.indexOf('function applyInviteCodeDeepLink'), app.indexOf('async function boot'));
  assert.doesNotMatch(inviteFn, /stripCodeDeepLinkFromHistory/);

  const xss = renderPortal({
    screen: 'code',
    email: 'a+<script>@example.test',
    codePrompt: 'invite',
  });
  assert.match(xss, /a\+&lt;script&gt;@example\.test/);
  assert.doesNotMatch(xss, /<script>/);

  const inviteTpl = readFileSync(join(root, 'supabase/templates/invite.html'), 'utf8');
  const magicTpl = readFileSync(join(root, 'supabase/templates/magic_link.html'), 'utf8');
  for (const tpl of [inviteTpl, magicTpl]) {
    assert.match(tpl, /Ingresar mi código/);
    assert.match(tpl, /\{\{ \.Token \}\}/);
    assert.match(tpl, /paso=codigo/);
    assert.match(tpl, /urlquery/);
    assert.doesNotMatch(tpl, /paso=codigo&email=\{\{ \.Email \}\}/);
  }
});

test('membresía activa muestra Pagado sin fecha en 2026', () => {
  const st = {
    membresias: [{ socioId: SOCIO, anio: 2026, estado: 'activa' }],
    renovaciones: [{
      id: 'r1',
      socioId: SOCIO,
      anio: 2026,
      fecha: '2026-03-01',
      reportado: 1200,
      estado: 'aprobada',
    }],
  };
  const est = estadoMembresiaAnio(st, SOCIO, 2026);
  assert.equal(est.word, 'Pagado');
  assert.equal(est.sub, 'Membresía activa');
  assert.equal(est.hidePaymentDatesForYear, true);
  assert.equal(shouldShowHistorialFecha(st, SOCIO, 2026), false);
  const hist = historialRenovacionMeta(st.renovaciones[0], st);
  assert.equal(hist.showFecha, false);
});

test('normalizeEvento deriva hora y tipo desde ISO en Chihuahua', () => {
  const junta = normalizeEvento({
    id: 'e1',
    title: 'Junta mensual',
    description: '',
    starts_at: '2026-12-11T15:00:00.000Z',
    ends_at: '2026-12-11T16:30:00.000Z',
    location: 'CANACO',
    minuta_url: null,
    created_by: 'u',
  });
  assert.equal(tipoEventoDesdeHorario(junta.inicio, junta.fin), 'Junta mensual');
  assert.match(formatoHoraEvento(junta.inicio, junta.fin), /9:00/);
  const convivio = normalizeEvento({
    id: 'e2',
    title: 'Cena',
    description: '',
    starts_at: '2026-12-18T01:30:00.000Z',
    ends_at: null,
    location: 'Sede',
    minuta_url: null,
    created_by: 'u',
  });
  assert.equal(convivio.tipo, 'Convivio');
});

test('fechaCivilChihuahua alinea el bloque de fecha con la zona horaria', () => {
  const tarde = fechaCivilChihuahua('2026-12-18T01:30:00.000Z');
  assert.equal(tarde.y, 2026);
  assert.equal(tarde.m, 12);
  assert.equal(tarde.d, 17);
  assert.match(tarde.abbr, /DIC/i);
});

test('textoEsperado en caja del servidor solo muestra monto', () => {
  assert.equal(textoEsperado(null), 'Elige la fecha');
  assert.match(textoEsperado({ monto: 1200 }), /1,?200/);
  assert.equal(textoEsperado({ monto: null }), 'Consultando la cuota…');
});

test('sin membresía muestra Por pagar y vencida usa su etiqueta', () => {
  assert.equal(estadoMembresiaAnio({ membresias: [], renovaciones: [] }, SOCIO, 2027).word, 'Por pagar');
  assert.equal(
    estadoMembresiaAnio({ membresias: [{ socioId: SOCIO, anio: 2026, estado: 'vencida' }], renovaciones: [] }, SOCIO, 2026).word,
    'Vencida',
  );
});

test('rutas y visibilidad por rol', () => {
  const socioState = { roles: ['socio'], socios: [{ id: SOCIO }], staff: false };
  assert.equal(canAccessRoute(parseHash('#/revision'), socioState), false);
  assert.equal(canAccessRoute(parseHash('#/cuotas'), socioState), true);
  assert.equal(normalizeRoute(parseHash('#/revision'), socioState).section, 'inicio');
  const staff = { roles: ['tesorero'], socios: [], staff: true };
  assert.equal(canAccessRoute(parseHash('#/revision'), staff), true);
  assert.equal(showSocio({ roles: ['admin_lectura'], socios: [] }), false);
  const mesa = { roles: ['mesa_directiva', 'socio'], socios: [], staff: true };
  assert.equal(esMesaDirectiva(mesa.roles), true);
  assert.equal(canEditEventos(mesa.roles), true);
  assert.equal(canManageUsuarios(mesa.roles), true);
  assert.equal(esMesaDirectiva(['socio']), false);
  assert.equal(portalTierFromRoles(['socio']), 'socio');
  assert.equal(portalTierFromRoles(['mesa_directiva', 'socio']), 'mesa_directiva');
  assert.equal(portalTierRoleLocked(['presidente']), true);
});

test('teléfono WhatsApp: validación y almacenamiento E.164', () => {
  const ok = validateMexicanMobile('614 123 4567');
  assert.equal(ok.ok, true);
  assert.equal(ok.e164, '+526141234567');
  assert.equal(validateMexicanMobile('526141234567').e164, '+526141234567');
  assert.equal(validateMexicanMobile('123').ok, false);
  assert.equal(validateMexicanMobile('').ok, false);
  assert.equal(hasStoredPhone({ telefono: '+526141234567' }), true);
  assert.equal(hasStoredPhone({ telefono: '6141234567' }), false);
  assert.equal(waMeUrl('+526141234567'), 'https://wa.me/526141234567');
});

test('falta teléfono muestra aviso obligatorio al entrar', () => {
  const html = renderPortal({
    screen: 'app',
    phoneGate: true,
    phoneGateError: '',
    route: { section: 'inicio', sub: '', sheet: null, query: new URLSearchParams() },
    userEmail: 'socio@example.test',
    roles: ['socio'],
    socios: [{ id: SOCIO, nombre: 'Fonda', slug: 'fonda', esSocioBase: false }],
    membresias: [],
    renovaciones: [],
    hoy: '2026-11-19',
    staff: false,
    pendientes: [],
    perfil: { nombre: '', telefono: '' },
    eventos: [],
    informacion: {},
  });
  assert.match(html, /phone-required-form/);
  assert.match(html, /Teléfono \(WhatsApp\)/);
  assert.match(html, /grupo de WhatsApp de la Sección/);
  assert.doesNotMatch(html, /data-sheet-close/);
  const saved = renderPortal({
    screen: 'app',
    phoneGate: false,
    route: { section: 'inicio', sub: '', sheet: null, query: new URLSearchParams() },
    userEmail: 'socio@example.test',
    roles: ['socio'],
    socios: [{ id: SOCIO, nombre: 'Fonda', slug: 'fonda', esSocioBase: false }],
    perfil: { telefono: '+526141234567' },
    hoy: '2026-11-19',
    staff: false,
    eventos: [],
    informacion: {},
  });
  assert.doesNotMatch(saved, /phone-required-form/);
});

test('shell v2 pinta menú y oculta cuotas sin ficha', () => {
  const html = renderPortal({
    screen: 'app',
    route: { section: 'inicio', sub: '', sheet: null, query: new URLSearchParams() },
    userEmail: 'socio@example.test',
    roles: ['socio'],
    socios: [{ id: SOCIO, nombre: 'Fonda', slug: 'fonda', esSocioBase: false }],
    membresias: [{ socioId: SOCIO, anio: 2026, estado: 'activa' }],
    renovaciones: [],
    hoy: '2026-11-19',
    staff: false,
    pendientes: [],
    eventos: [],
    informacion: { avisos: { destacado: null, anteriores: [] }, requisitos: [], proveedores: [], documentos: [], whatsapp: null },
  });
  assert.match(html, /aria-label="Menú del portal"/);
  assert.match(html, /#\/cuotas/);
  assert.match(html, /Pagado/);
  const consulta = renderPortal({
    screen: 'app',
    route: { section: 'inicio', sub: '', sheet: null, query: new URLSearchParams() },
    userEmail: 'c@example.test',
    roles: ['admin_lectura'],
    socios: [],
    staff: true,
    pendientes: [],
    hoy: '2026-11-19',
    eventos: [],
    informacion: {},
  });
  assert.doesNotMatch(consulta, /href="#\/cuotas"/);
});

test('el repo no guarda la service role ni abre otros origenes', () => {
  const headers = readFileSync(join(root, 'site/_headers'), 'utf8');
  assert.match(headers, /connect-src 'self' https:\/\/lynbusuqmexsehpvaqev\.supabase\.co wss:\/\/lynbusuqmexsehpvaqev\.supabase\.co/);
  assert.doesNotMatch(headers, /\*\.supabase\.co/);
  function headerBlock(pathKey) {
    const lines = headers.split('\n');
    let capture = false;
    const out = [];
    for (const line of lines) {
      if (line.trim() === pathKey) {
        capture = true;
        continue;
      }
      if (capture && /^\S/.test(line)) break;
      if (capture) out.push(line);
    }
    return out.join('\n');
  }
  const siteBlock = headerBlock('/*');
  const portalBlock = headerBlock('/portal/*');
  assert.match(siteBlock, /script-src 'self' 'unsafe-inline'/);
  assert.match(portalBlock, /! Content-Security-Policy/);
  assert.match(
    portalBlock,
    /script-src 'self' https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js\//,
  );
  assert.doesNotMatch(
    portalBlock,
    /script-src[^;]*https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js(?:\s|;|$)/,
  );
  assert.doesNotMatch(
    portalBlock,
    /script-src[^;]*https:\/\/static\.cloudflareinsights\.com(?:[';\s]|$)/,
  );
  assert.match(portalBlock, /connect-src[^;]*https:\/\/cloudflareinsights\.com/);
  assert.doesNotMatch(portalBlock, /script-src 'self' 'unsafe-inline'/);
  assert.match(siteBlock, /script-src 'self' 'unsafe-inline' https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js\//);
  assert.match(siteBlock, /connect-src[^;]*https:\/\/cloudflareinsights\.com/);
  assert.doesNotMatch(
    siteBlock,
    /script-src[^;]*https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js(?:\s|;|$)/,
  );
  const redirects = readFileSync(join(root, 'site/_redirects'), 'utf8');
  assert.match(redirects, /\/entrar \/portal\/ 301/);
  assert.match(redirects, /\/entrar\/ \/portal\/ 301/);
  const layout = readFileSync(join(root, 'site/assets/layout.js'), 'utf8');
  assert.match(layout, /href: '\/portal\/', label: 'Socios'/);
  assert.match(layout, /href="\/portal\/">Entrar socios/);
  const vendor = readFileSync(join(root, 'site/assets/vendor/supabase.js'));
  const hash = createHash('sha256').update(vendor).digest('hex');
  assert.equal(hash, '8816af04d9915dbba1882d6f84f0b402dc40268063a63d9c66d24f52f371c263');
  const config = readFileSync(join(root, 'site/assets/portal/config.mjs'), 'utf8');
  assert.match(config, /sb_publishable_/);
  assert.doesNotMatch(config, /service_role/);
  const app = readFileSync(join(root, 'site/assets/portal/app.mjs'), 'utf8');
  assert.match(app, /detectSessionInUrl: false/);
  assert.doesNotMatch(app, /localStorage\.setItem|sessionStorage/);
  const api = readFileSync(join(root, 'site/assets/portal/api.mjs'), 'utf8');
  assert.match(api, /shouldCreateUser: false/);
  assert.match(api, /type: 'email'/);
  assert.doesNotMatch(api, /type: 'invite'/);
});

test('calendario: fecha con etiqueta en español y código sin letras', () => {
  assert.match(formatFechaPickerLabel('2026-12-04'), /2026/);
  assert.match(formatFechaPickerLabel('2026-12-04'), /dic/i);
  assert.equal(formatFechaPickerLabel(''), 'Elige una fecha');
  assert.equal(normalizeLoginCodeInput('12 34-56'), '123456');
  assert.equal(normalizeLoginCodeInput('123 456'), '123456');
  assert.equal(normalizeLoginCodeInput('12ab34cd'), '1234');
  assert.equal(normalizeLoginCodeInput('1234567'), '123456');
  const codeHtml = readFileSync(join(root, 'site/assets/portal/view.mjs'), 'utf8');
  assert.doesNotMatch(codeHtml, /id="code"[^>]*maxlength/);
  const app = readFileSync(join(root, 'site/assets/portal/app.mjs'), 'utf8');
  assert.match(app, /normalizeLoginCodeInput/);
  assert.match(app, /correo válido/);
  const NON_PRESI_HINT = 'Hasta 2 usuarios por ficha. Invita desde el roster. Solo la presidencia cambia los roles del portal.';
  const cuentaTesorero = renderPortal({
    screen: 'app',
    route: { section: 'inicio', sub: '', sheet: 'cuenta', query: new URLSearchParams() },
    userEmail: 'tesorero@example.test',
    roles: ['tesorero'],
    socios: [{ id: SOCIO, nombre: 'Fonda', slug: 'fonda' }],
    staff: true,
    restaurantesUsuarios: [{ socio_id: SOCIO, nombre: 'Fonda', contactos: [] }],
    hoy: '2026-11-19',
  });
  assert.match(cuentaTesorero, new RegExp(`<p class="hint">${NON_PRESI_HINT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</p>`));
  const dateInput = readFileSync(join(root, 'site/assets/portal/dateInput.mjs'), 'utf8');
  const dateCss = readFileSync(join(root, 'site/assets/portal/portal-v2.css'), 'utf8');
  assert.match(dateInput, /date-picker-display/);
  assert.match(dateInput, /showPicker/);
  assert.match(dateInput, /try\s*\{/);
  assert.doesNotMatch(dateInput, /date-picker-btn/);
  assert.doesNotMatch(dateCss, /\.date-picker-native\{[^}]*pointer-events:\s*none/);
  assert.match(dateCss, /date-picker-shell:focus-within \.date-picker-display/);
  assert.match(dateCss, /border-color:var\(--blue\)/);
  assert.match(dateCss, /date-picker-native/);
  const revision = renderPortal({
    screen: 'app',
    route: { section: 'revision', sub: '', sheet: null, query: new URLSearchParams() },
    userEmail: 'presi@example.test',
    roles: ['presidente'],
    socios: [],
    staff: true,
    puedeAprobar: true,
    pendientes: [{
      id: 'p1', socioId: OTHER, socioNombre: 'Cocina', esSocioBase: false,
      esPropio: false, horas24: false, anio: 2027, fecha: '2026-11-02', reportado: 1200,
      esperadoServidor: 1200, path: null, metodo: 'transferencia',
    }],
    selId: 'p1',
    hoy: '2026-11-19',
  });
  assert.match(revision, /fv-fecha-short/);
});

test('calendario conserva borrador e id tras error al guardar', () => {
  const draft = {
    id: 'ev-edit-1',
    titulo: 'Junta ordinaria',
    descripcion: 'Notas',
    fecha: '2026-12-10',
    hora: '10:00',
    fin_fecha: '',
    fin_hora: '',
    lugar: 'Sede',
    minuta_url: 'http://x',
  };
  const html = renderPortal({
    screen: 'app',
    route: { section: 'calendario', sub: '', sheet: null, query: new URLSearchParams() },
    roles: ['presidente'],
    staff: true,
    eventos: [{ id: 'ev-edit-1', titulo: 'Junta ordinaria', inicio: '2026-12-10T16:00:00.000Z' }],
    eventoFormDraft: draft,
    eventoFormError: 'La minuta debe ser una URL que empiece con https://.',
    hoy: '2026-11-19',
  });
  assert.match(html, /data-id="ev-edit-1"/);
  assert.match(html, /value="Junta ordinaria"/);
  assert.match(html, /value="http:\/\/x"/);
  assert.match(html, /evento-form-error[\s\S]*La minuta debe/);
  assert.match(html, /Junta ordinaria/);
  const fromEdit = eventoDraftFromEvento({
    id: 'ev-edit-1',
    titulo: 'Previo',
    inicio: '2026-12-10T16:00:00.000Z',
    fin: null,
    descripcion: '',
    lugar: '',
    minutaUrl: 'http://bad',
  });
  assert.equal(fromEdit.id, 'ev-edit-1');
  assert.equal(fromEdit.minuta_url, 'http://bad');
});

test('calendario: error de carga visible sin vacío para socios', () => {
  const html = renderPortal({
    screen: 'app',
    route: { section: 'calendario', sub: '', sheet: null, query: new URLSearchParams() },
    roles: ['socio'],
    staff: false,
    eventos: [],
    eventosLoadError: 'No pudimos cargar el calendario.',
    hoy: '2026-11-19',
  });
  assert.match(html, /No se pudo cargar el calendario/);
  assert.match(html, /Revisa tu conexión e inténtalo de nuevo/);
  assert.match(html, /id="retry-eventos-load"/);
  assert.doesNotMatch(html, /Sin eventos próximos/);
});

test('calendario: reintentar vuelve a pedir eventos', async () => {
  const calls = [];
  const state = { eventos: [], eventosLoadError: 'falló', eventosRetrying: false };
  const load = async () => {
    calls.push(1);
    return {
      ok: true,
      eventos: [{ id: 'e1', titulo: 'Junta', inicio: '2026-12-10T16:00:00.000Z' }],
    };
  };
  const ok = await reloadEventosCalendar(state, load);
  assert.equal(ok, true);
  assert.equal(calls.length, 1);
  assert.equal(state.eventosLoadError, '');
  assert.equal(state.eventos.length, 1);
  assert.equal(state.eventosRetrying, false);
  const appJs = readFileSync(join(root, 'site/assets/portal/app.mjs'), 'utf8');
  assert.match(appJs, /bindCalendarioRetry/);
  assert.match(appJs, /addEventListener\('click'/);
});

test('calendario: error al guardar deja la lista y muestra alerta en el formulario', () => {
  const html = renderPortal({
    screen: 'app',
    route: { section: 'calendario', sub: '', sheet: null, query: new URLSearchParams() },
    roles: ['presidente'],
    staff: true,
    eventos: [{ id: 'ev-1', titulo: 'Junta mensual', inicio: '2026-12-15T16:00:00.000Z', tipo: 'junta' }],
    eventoFormError: 'La minuta debe ser una URL que empiece con https://.',
    hoy: '2026-11-19',
  });
  assert.match(html, /evento-form-error[\s\S]*La minuta debe/);
  assert.match(html, /Junta mensual/);
  assert.doesNotMatch(html, /No se pudo cargar el calendario/);
});

test('eventoFormDraft: limpiar al salir, borrar, cancelar y nuevo', () => {
  assert.equal(shouldClearEventoFormDraftOnLeave('calendario', 'inicio'), true);
  assert.equal(shouldClearEventoFormDraftOnLeave('calendario', 'calendario'), false);
  assert.equal(shouldClearEventoFormDraftOnLeave('inicio', 'calendario'), false);
  const draft = { id: 'ev-1', titulo: 'A' };
  assert.equal(eventoFormDraftAfterDelete(draft, 'ev-1'), null);
  assert.deepEqual(eventoFormDraftAfterDelete(draft, 'ev-2'), draft);
  const editing = renderPortal({
    screen: 'app',
    route: { section: 'calendario', sub: '', sheet: null, query: new URLSearchParams() },
    roles: ['presidente'],
    staff: true,
    eventoFormDraft: { id: 'ev-1', titulo: 'Junta', fecha: '', hora: '', descripcion: '', fin_fecha: '', fin_hora: '', lugar: '', minuta_url: '' },
    eventos: [],
    hoy: '2026-11-19',
  });
  assert.match(editing, /data-cancel-evento-edit/);
  assert.match(editing, /data-new-evento/);
  assert.match(editing, /data-id="ev-1"/);
  const fresh = renderPortal({
    screen: 'app',
    route: { section: 'calendario', sub: '', sheet: null, query: new URLSearchParams() },
    roles: ['presidente'],
    staff: true,
    eventoFormDraft: null,
    eventos: [],
    hoy: '2026-11-19',
  });
  assert.doesNotMatch(fresh, /data-cancel-evento-edit/);
  const appJs = readFileSync(join(root, 'site/assets/portal/app.mjs'), 'utf8');
  assert.match(appJs, /shouldClearEventoFormDraftOnLeave/);
  assert.match(appJs, /eventoFormDraftAfterDelete/);
  assert.match(appJs, /data-cancel-evento-edit|dataset\.cancelEventoEdit/);
});

test('revisión: error de comprobante usa toast, no adminError inline', () => {
  const appJs = readFileSync(join(root, 'site/assets/portal/app.mjs'), 'utf8');
  const block = appJs.slice(appJs.indexOf("btn.dataset.comprobantePath"), appJs.indexOf("btn.dataset.queueId"));
  assert.match(block, /showToast/);
  assert.doesNotMatch(block, /adminError/);
  const lectura = renderPortal({
    screen: 'app',
    route: { section: 'revision', sub: '', sheet: null, query: new URLSearchParams() },
    roles: ['admin'],
    staff: true,
    puedeAprobar: false,
    selId: 'p1',
    pendientes: [{
      id: 'p1', socioId: OTHER, socioNombre: 'Cocina', esSocioBase: false,
      esPropio: false, horas24: false, anio: 2027, fecha: '2026-11-02', reportado: 1200,
      esperadoServidor: 1200, path: `${OTHER}/x.pdf`, metodo: 'transferencia',
    }],
    hoy: '2026-11-19',
  });
  assert.doesNotMatch(lectura, /decide-form/);
  assert.match(lectura, /data-comprobante-path/);
});

test('revisión: intro según rol y un solo aviso de bloqueo', () => {
  assert.match(revisionQueueIntro(['presidente'], false), /Tú o el tesorero/);
  assert.doesNotMatch(revisionQueueIntro(['presidente'], false), /Tú o la presidencia/);
  assert.match(revisionQueueIntro(['tesorero'], false), /Tú o la presidencia/);
  const propio = renderPortal({
    screen: 'app',
    route: { section: 'revision', sub: '', sheet: null, query: new URLSearchParams() },
    roles: ['tesorero'],
    staff: true,
    puedeAprobar: true,
    selId: 'px',
    pendientes: [{
      id: 'px', socioId: SOCIO, socioNombre: 'Mío', esSocioBase: false,
      esPropio: true, horas24: false, anio: 2027, fecha: '2026-11-02', reportado: 1200,
      esperadoServidor: 1200, path: null, metodo: 'transferencia',
    }],
    hoy: '2026-11-19',
  });
  assert.equal((propio.match(/class="lock"/g) || []).length, 1);
  const appJs = readFileSync(join(root, 'site/assets/portal/app.mjs'), 'utf8');
  assert.match(appJs, /Usa el botón Invitar/);
  assert.doesNotMatch(appJs, /Use el botón Invitar/);
  const inviteFn = readFileSync(join(root, 'supabase/functions/portal-usuarios/index.ts'), 'utf8');
  assert.match(inviteFn, /asigna el usuario desde la Presidencia/);
  const viewJs = readFileSync(join(root, 'site/assets/portal/view.mjs'), 'utf8');
  assert.match(viewJs, /PASSWORD_REQUIREMENTS_HINT/);
  assert.match(PASSWORD_REQUIREMENTS_HINT, /minúscula/);
});

test('login: fallo al enviar código usa un solo mensaje neutro', () => {
  const notFound = mapAuthError({ message: 'User not found', error_code: 'user_not_found' }, 'send');
  const otpDisabled = mapAuthError({ error_code: 'otp_disabled', message: 'Signups not allowed for otp', status: 422 }, 'send');
  assert.equal(notFound, otpDisabled);
  assert.equal(notFound, SEND_CODE_FAILURE_MESSAGE);
  const loginHtml = renderPortal({ screen: 'login', error: SEND_CODE_FAILURE_MESSAGE });
  assert.match(loginHtml, /Si tu correo está registrado/);
  assert.match(loginHtml, /class="lock" role="status"/);
  assert.doesNotMatch(loginHtml, /class="alert"/);
  assert.doesNotMatch(loginHtml, /Ya tienes una invitación/);
  const loginOther = renderPortal({ screen: 'login', error: 'Demasiados intentos. Espera unos minutos antes de volver a intentarlo.' });
  assert.match(loginOther, /class="alert"/);
});

test('sitio público: CSP permite beacon con slash en script-src', () => {
  const headers = readFileSync(join(root, 'site/_headers'), 'utf8');
  const siteLine = headers.split('\n').find((l) => l.includes('Content-Security-Policy') && l.includes('unsafe-inline'));
  assert.match(siteLine, /beacon\.min\.js\//);
  assert.match(siteLine, /connect-src[^;]*cloudflareinsights\.com/);
  const cspCount = (headers.match(/Content-Security-Policy:/g) || []).length;
  assert.equal(cspCount, 2);
});

test('inicio: hoja cuenta por encima de ficha en 390px', () => {
  const css = readFileSync(join(root, 'site/assets/portal/portal-v2.css'), 'utf8');
  assert.match(css, /max-width:390px[\s\S]*body\.app\[data-sheet\].*z-index:81/);
  assert.match(css, /body\.app\[data-sheet\] \.portal-confirm\{[^}]*z-index:91/);
  assert.match(css, /body\.app\[data-sheet\] \.portal-confirm-scrim\{[^}]*z-index:90/);
});

test('reportar pago: nombre de archivo en el control', () => {
  const viewJs = readFileSync(join(root, 'site/assets/portal/view.mjs'), 'utf8');
  const appJs = readFileSync(join(root, 'site/assets/portal/app.mjs'), 'utf8');
  const css = readFileSync(join(root, 'site/assets/portal/portal-v2.css'), 'utf8');
  assert.match(viewJs, /comprobante-filename/);
  assert.match(appJs, /comprobante-filename/);
  assert.match(appJs, /nameEl\.textContent = file\.name/);
  assert.match(appJs, /setAttribute\('title', file\.name\)/);
  assert.match(css, /\.comprobante-filename\{[^}]*text-overflow:ellipsis/);
  assert.match(css, /\.drop\{[^}]*min-width:0[^}]*max-width:100%[^}]*overflow:hidden/);
  assert.match(css, /\.drop > span:has\(\.comprobante-filename\)\{[^}]*flex:1 1 auto/);
  assert.match(css, /\.drawer-body\{[^}]*min-width:0/);
  assert.match(css, /\.drawer \.field\{min-width:0\}/);
  assert.match(appJs, /Elige un archivo/);
});

test('inicio: carga de extras y enlace a directorio solo con slug', () => {
  assert.equal(directorioFichaHref({ slug: 'fonda-norte' }), '/restaurantes/#r-fonda-norte');
  assert.equal(directorioFichaHref({ slug: '' }), '');
  assert.equal(directorioFichaHref(null), '');
  const loading = renderPortal({
    screen: 'app',
    route: { section: 'inicio', sub: '', sheet: null, query: new URLSearchParams() },
    roles: ['socio'],
    socios: [{ id: SOCIO, nombre: 'Fonda', slug: 'fonda' }],
    membresias: [{ socio_id: SOCIO, anio: 2026, estado: 'activa' }],
    cuotas: [{ anio: 2026, monto: 1200 }],
    staff: false,
    inicioExtrasReady: false,
    hoy: '2026-11-19',
  });
  assert.match(loading, /Cargando tu inicio/);
  assert.match(loading, /class="hm"/);
  assert.match(loading, /Membresía 2026/);
  assert.match(loading, /Tu ficha en el directorio/);
  assert.match(loading, /Próximo evento[\s\S]*class="sk"/);
  assert.match(loading, /Último aviso[\s\S]*class="sk"/);
  const css = readFileSync(join(root, 'site/assets/portal/portal-v2.css'), 'utf8');
  assert.match(css, /\.sk\{[^}]*border-radius:var\(--r-tile\)/);
  const sinSlug = renderPortal({
    screen: 'app',
    route: { section: 'inicio', sub: '', sheet: null, query: new URLSearchParams() },
    roles: ['socio'],
    socios: [{ id: SOCIO, nombre: 'Fonda', slug: '' }],
    staff: false,
    inicioExtrasReady: true,
    hoy: '2026-11-19',
  });
  assert.match(sinSlug, /Tu ficha en el directorio/);
  assert.doesNotMatch(sinSlug, /Ver mi ficha/);
  const appJs = readFileSync(join(root, 'site/assets/portal/app.mjs'), 'utf8');
  assert.match(appJs, /inicioExtrasReady = false/);
});

test('paint sincroniza data-sheet y atributos en document.body', () => {
  const mockBody = () => {
    const attrs = {};
    return {
      className: '',
      setAttribute(name, value) {
        attrs[name] = value;
      },
      removeAttribute(name) {
        delete attrs[name];
      },
      getAttribute(name) {
        return attrs[name] ?? null;
      },
    };
  };
  const openWithSheet = ' class="app" data-page="inicio" data-sheet="cuenta"';
  const parsed = parsePortalBodyOpenTag(openWithSheet);
  assert.equal(parsed.dataSheet, 'cuenta');
  assert.equal(parsed.dataPage, 'inicio');
  const body = mockBody();
  applyPortalBodyAttrs(body, parsed);
  assert.equal(body.getAttribute('data-sheet'), 'cuenta');
  assert.equal(body.getAttribute('data-page'), 'inicio');
  assert.equal(body.className, 'app');
  const cleared = parsePortalBodyOpenTag(' class="app" data-page="inicio"');
  applyPortalBodyAttrs(body, cleared);
  assert.equal(body.getAttribute('data-sheet'), null);
  assert.equal(body.getAttribute('data-page'), 'inicio');
  const app = readFileSync(join(root, 'site/assets/portal/app.mjs'), 'utf8');
  assert.match(app, /syncPortalBodyFromOpenTag\(document\.body/);
  const withTopbar = parsePortalBodyOpenTag(' class="app" data-page="inicio" data-topbar="over"');
  applyPortalBodyAttrs(body, withTopbar);
  assert.equal(body.getAttribute('data-topbar'), 'over');
  applyPortalBodyAttrs(body, cleared);
  assert.equal(body.getAttribute('data-topbar'), null);
});
