import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config.mjs';
import { createPortalApi } from './api.mjs';
import { anioSugerido, aniosPermitidos, hoyChihuahua, montoEsperado, tipoMembresia } from './money.mjs';
import { RESEND_SECONDS, parseMonto, validateEmail } from './validate.mjs';
import { motivoNecesario } from './errors.mjs';
import { parseCodeDeepLink, stripCodeDeepLinkFromHistory } from './deepLink.mjs';
import { defaultRouteFor, parseRouteFromHash, routeAllowed } from './router.mjs';
import { captureDecideDrafts, renderPortal, textoEsperado } from './view.mjs';

const root = document.getElementById('portal-root');
const hoy = () => hoyChihuahua();

const state = {
  screen: 'loading',
  busy: false,
  email: '',
  secondsLeft: 0,
  error: '',
  hoy: hoy(),
  drafts: {},
};

let timer = null;
let home = null;

const client = globalThis.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storage: window.localStorage,
  },
});

const api = createPortalApi(client, { allowedOrigin: new URL(SUPABASE_URL).origin });

const LOAD_ERROR = 'No pudimos cargar su información. Si ya envió un aviso o una decisión, no lo repita.';

function portalContext() {
  return {
    staff: Boolean(state.staff),
    hasSocio: (state.socios || []).length > 0,
  };
}

function syncRoute({ replace = false } = {}) {
  if (state.screen !== 'app') return;
  const ctx = portalContext();
  let route = parseRouteFromHash(window.location.hash);
  if (!routeAllowed(route, ctx)) {
    route = defaultRouteFor(ctx);
    const next = `${window.location.pathname}${window.location.search}#${route}`;
    if (replace) window.history.replaceState(null, '', next);
    else window.location.hash = route;
  }
  state.route = route;
}

function paint() {
  state.drafts = captureDecideDrafts(root, state.drafts || {});
  if (state.screen === 'app') syncRoute({ replace: true });
  root.innerHTML = renderPortal(state);
  if (state.screen === 'app' && state.route === 'cuotas') {
    refreshPreview();
  }
}

function showLoadError(message = LOAD_ERROR) {
  state.screen = 'load-error';
  state.error = message;
  state.busy = false;
}

function stopTimer() {
  if (timer) clearInterval(timer);
  timer = null;
}

function startTimer() {
  stopTimer();
  state.secondsLeft = RESEND_SECONDS;
  timer = setInterval(() => {
    state.secondsLeft -= 1;
    const el = document.getElementById('resend-left');
    if (el) el.textContent = state.secondsLeft > 0 ? `Disponible en ${state.secondsLeft} s` : '';
    if (state.secondsLeft <= 0) {
      stopTimer();
      const btn = document.getElementById('resend');
      if (btn) btn.disabled = false;
    }
  }, 1000);
}

function applyHome(data) {
  home = data;
  Object.assign(state, {
    screen: 'app',
    busy: false,
    error: '',
    userEmail: data.email,
    telefono: data.telefono || '',
    roles: data.roles,
    socios: data.socios,
    membresias: data.membresias,
    renovaciones: data.renovaciones,
    cuotas: data.cuotas,
    staff: data.staff,
    puedeAprobar: data.puedeAprobar,
    pendientes: data.pendientes,
    hoy: hoy(),
    fecha: hoy(),
    anio: anioSugerido(hoy()),
    pagoError: '',
    pagoNote: '',
    adminError: '',
    adminNote: '',
    esperadoTexto: 'Elija la fecha para consultar la cuota.',
  });
  if (!window.location.hash) {
    const initial = defaultRouteFor(portalContext());
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${initial}`);
  }
  paint();
}

async function reloadHome() {
  const loaded = await api.loadHome();
  if (!loaded.ok) {
    if (loaded.signedOut) {
      state.screen = 'login';
      state.error = '';
      return false;
    }
    showLoadError(loaded.message || LOAD_ERROR);
    return false;
  }
  applyHome(loaded);
  return true;
}

function applyInviteCodeDeepLink(deep) {
  if (!deep.ok) return false;
  state.screen = 'code';
  state.email = deep.email;
  state.codePrompt = 'invite';
  state.error = '';
  state.secondsLeft = 0;
  stopTimer();
  return true;
}

async function boot() {
  state.screen = 'loading';
  state.busy = true;
  state.error = '';
  paint();
  try {
    const deep = parseCodeDeepLink(new URLSearchParams(window.location.search));
    if (deep.strip) stripCodeDeepLinkFromHistory();
    const { data } = await client.auth.getSession();
    if (!data?.session) {
      if (applyInviteCodeDeepLink(deep)) return;
      state.screen = 'login';
      return;
    }
    await reloadHome();
  } catch {
    showLoadError('No pudimos abrir su sesión. Intente de nuevo.');
  } finally {
    state.busy = false;
    if (state.screen !== 'app') paint();
  }
}

function socioById(id) {
  return (state.socios || []).find((s) => s.id === id);
}

function localMonto(socioId, fecha, anio) {
  const socio = socioById(socioId);
  const cuota = (state.cuotas || []).find((c) => c.anio === Number(anio));
  if (!socio || !cuota) return null;
  const tipo = tipoMembresia({
    esSocioBase: socio.esSocioBase,
    anio,
    membresias: state.membresias,
    renovaciones: state.renovaciones,
  });
  return montoEsperado({ cuota: cuota.monto, tipo, fecha, anio });
}

async function refreshPreview() {
  const fecha = document.getElementById('fecha')?.value;
  const anio = document.getElementById('anio')?.value;
  const socioId = document.getElementById('socio')?.value;
  const slot = document.getElementById('esperado');
  if (!fecha || !anio || !socioId || !slot) return;
  slot.textContent = 'Consultando la cuota…';
  const local = localMonto(socioId, fecha, anio);
  const preview = await api.previewMonto(socioId, fecha, anio);
  if (!document.getElementById('esperado')) return;
  document.getElementById('esperado').textContent = textoEsperado(
    preview.ok ? { monto: preview.monto, local } : { error: preview.message }
  );
}

function syncAnioOptions() {
  const fecha = document.getElementById('fecha')?.value;
  const select = document.getElementById('anio');
  if (!fecha || !select) return;
  const current = Number(select.value);
  const opts = aniosPermitidos(fecha);
  const next = opts.includes(current) ? current : anioSugerido(fecha);
  select.innerHTML = opts.map((n) => `<option value="${n}">${n}</option>`).join('');
  select.value = String(next);
}

root.addEventListener('submit', async (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  event.preventDefault();
  if (form.id === 'login-form') {
    state.busy = true;
    state.error = '';
    paint();
    const result = await api.sendCode(new FormData(form).get('email'));
    state.busy = false;
    if (!result.ok) {
      state.error = result.message;
      paint();
      return;
    }
    state.email = result.email;
    state.screen = 'code';
    state.codePrompt = 'sent';
    state.error = '';
    startTimer();
    paint();
    return;
  }
  if (form.id === 'code-form') {
    state.busy = true;
    state.error = '';
    paint();
    const result = await api.verifyCode(state.email, new FormData(form).get('code'));
    if (!result.ok) {
      state.busy = false;
      state.screen = 'code';
      state.error = result.message;
      paint();
      return;
    }
    stopTimer();
    try {
      await reloadHome();
    } catch {
      showLoadError();
    } finally {
      state.busy = false;
      if (state.screen !== 'app') paint();
    }
    return;
  }
  if (form.id === 'pago-form') {
    state.busy = true;
    state.pagoError = '';
    state.pagoNote = '';
    const data = new FormData(form);
    const fecha = data.get('fecha');
    const anio = data.get('anio');
    state.fecha = fecha;
    state.anio = anio;
    state.monto = data.get('monto');
    state.metodo = data.get('metodo');
    state.socioId = data.get('socio');
    const file = form.querySelector('#comprobante').files[0];
    paint();
    try {
      const result = await api.reportarPago({
        socioId: data.get('socio'),
        fecha,
        anio,
        monto: data.get('monto'),
        metodo: data.get('metodo'),
        file,
        hoy: hoy(),
      });
      if (!result.ok) {
        state.pagoError = result.message;
        state.fecha = fecha;
        state.anio = anio;
        return;
      }
      const opened = await reloadHome();
      if (opened) state.pagoNote = 'Recibimos su aviso. Queda pendiente hasta que la Sección lo revise.';
    } catch {
      showLoadError();
    } finally {
      state.busy = false;
      paint();
      if (state.screen === 'app') refreshPreview();
    }
    return;
  }
  if (form.id === 'password-form') {
    const msg = document.getElementById('password-msg');
    const result = await api.setPassword(new FormData(form).get('password'));
    if (msg) msg.textContent = result.message;
    if (result.ok) form.reset();
    return;
  }
  if (form.id === 'phone-form') {
    const msg = document.getElementById('phone-msg');
    const result = await api.setTelefono(new FormData(form).get('telefono'));
    if (msg) msg.textContent = result.message;
    if (result.ok) state.telefono = result.telefono || '';
    state.phoneMsg = result.message;
    return;
  }
  if (form.classList.contains('decide-form')) {
    const submitter = event.submitter;
    const decision = submitter?.value;
    const data = new FormData(form);
    const fechaNueva = data.get('fecha');
    const overrideRaw = String(data.get('override') || '').trim();
    const motivo = String(data.get('motivo') || '').trim();
    const reportado = Number(form.dataset.reportado);
    const esperado = form.dataset.esperado === '' ? null : Number(form.dataset.esperado);
    try {
      let esperadoNuevo = esperado;
      if (fechaNueva && fechaNueva !== form.dataset.fecha) {
        const preview = await api.previewMonto(
          state.pendientes.find((p) => p.id === form.dataset.id)?.socioId,
          fechaNueva,
          state.pendientes.find((p) => p.id === form.dataset.id)?.anio
        );
        if (preview.ok) esperadoNuevo = preview.monto;
      }
      const override = overrideRaw ? parseMonto(overrideRaw) : null;
      if (override && !override.ok) {
        state.adminError = override.error;
        return;
      }
      if (decision === 'aprobar' && motivoNecesario({
        reportado,
        esperado,
        fechaOriginal: form.dataset.fecha,
        fechaNueva,
        override: override ? override.value : '',
        esperadoNuevo,
      }) && !motivo) {
        state.adminError = 'Ese cambio de monto necesita un motivo.';
        return;
      }
      state.busy = true;
      state.adminError = '';
      const result = decision === 'rechazar'
        ? await api.rechazar({ id: form.dataset.id, motivo })
        : await api.aprobar({
          id: form.dataset.id,
          fecha: fechaNueva && fechaNueva !== form.dataset.fecha ? fechaNueva : null,
          override: override ? override.value : null,
          motivo,
        });
      if (!result.ok) {
        state.adminError = result.message;
        return;
      }
      const opened = await reloadHome();
      if (opened) state.adminNote = decision === 'rechazar' ? 'El pago quedó rechazado.' : 'El pago quedó aprobado.';
    } catch {
      showLoadError();
    } finally {
      state.busy = false;
      paint();
    }
  }
});

root.addEventListener('click', async (event) => {
  const btn = event.target.closest('button');
  if (!btn) return;
  if (btn.id === 'retry-home') {
    boot();
    return;
  }
  if (btn.dataset.comprobantePath) {
    btn.disabled = true;
    try {
      const result = await api.comprobanteFirmado(btn.dataset.comprobantePath);
      if (!result.ok) {
        state.adminError = result.message;
        paint();
        return;
      }
      window.open(result.url, '_blank', 'noopener');
    } catch {
      state.adminError = 'No pudimos preparar la descarga. Intente de nuevo.';
      paint();
    } finally {
      if (btn.isConnected) btn.disabled = false;
    }
    return;
  }
  if (btn.id === 'have-code') {
    const email = validateEmail(document.getElementById('email')?.value);
    if (!email.ok) {
      state.error = email.error;
      paint();
      return;
    }
    state.email = email.email;
    state.screen = 'code';
    state.codePrompt = 'invite';
    state.error = '';
    stopTimer();
    state.secondsLeft = 0;
    paint();
    return;
  }
  if (btn.id === 'change-email') {
    stopTimer();
    state.screen = 'login';
    state.error = '';
    state.codePrompt = '';
    state.secondsLeft = 0;
    paint();
    return;
  }
  if (btn.id === 'resend') {
    btn.disabled = true;
    const result = await api.sendCode(state.email);
    if (!result.ok) {
      state.error = result.message;
      paint();
      return;
    }
    state.codePrompt = 'sent';
    state.error = '';
    startTimer();
    paint();
    return;
  }
  if (btn.id === 'sign-out') {
    await api.signOut();
    home = null;
    stopTimer();
    Object.assign(state, {
      screen: 'login',
      email: '',
      error: '',
      userEmail: '',
      roles: [],
      socios: [],
      staff: false,
      pendientes: [],
    });
    paint();
  }
});

root.addEventListener('change', (event) => {
  if (event.target?.id === 'fecha') syncAnioOptions();
  if (['fecha', 'anio', 'socio'].includes(event.target?.id)) refreshPreview();
});

window.addEventListener('hashchange', () => {
  if (state.screen !== 'app') return;
  syncRoute({ replace: true });
  paint();
});

boot();
