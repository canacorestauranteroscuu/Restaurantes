import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config.mjs';
import { createPortalApi } from './api.mjs';
import { anioSugerido, aniosPermitidos, hoyChihuahua, montoEsperado, tipoMembresia } from './money.mjs';
import { RESEND_SECONDS, normalizeLoginCodeInput, parseMonto, validateEmail } from './validate.mjs';
import { motivoNecesario } from './errors.mjs';
import { parseCodeDeepLink, stripCodeDeepLinkFromHistory } from './deepLink.mjs';
import { bindDatePickers } from './dateInput.mjs';
import { syncPortalBodyFromOpenTag } from './bodySync.mjs';
import {
  combineEventoIso,
  emptyEventoFormDraft,
  eventoDraftFromFormData,
  eventoDraftFromEvento,
  eventoFormDraftAfterDelete,
  shouldClearEventoFormDraftOnLeave,
  applyEventosLoad,
  reloadEventosCalendar,
} from './eventoForm.mjs';
import { captureDecideDrafts, renderPortal, textoEsperado } from './view.mjs';
import { parseHash, normalizeRoute, hashFor } from './routes.mjs';
import { canManageUsuarios } from './helpers.mjs';
import { hasStoredPhone, validateMexicanMobile } from './phone.mjs';

document.documentElement.classList.add('js');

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
  route: null,
  routeBeforeSheet: null,
  selId: null,
  calMonth: null,
  calView: 'proximos',
  infoTab: 'avisos',
  eventos: [],
  eventosLoadError: '',
  eventoFormError: '',
  eventosRetrying: false,
  eventoFormDraft: null,
  inicioExtrasReady: true,
  informacion: null,
  perfil: { nombre: '', telefono: '' },
  usuariosRestaurante: [],
  restaurantesUsuarios: [],
  cuentaError: '',
  cuentaNote: '',
  restaurantCount: null,
  passwordOpen: false,
  phoneOpen: false,
  phoneGate: false,
  phoneGateError: '',
  toastMessage: '',
  confirm: null,
  esperadoMonto: null,
};

let timer = null;
let home = null;
let sheetReturnHash = null;

const client = globalThis.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storage: window.localStorage,
  },
});

const api = createPortalApi(client, { allowedOrigin: new URL(SUPABASE_URL).origin });

const LOAD_ERROR = 'No pudimos cargar tu información. Si ya enviaste un aviso o una decisión, no lo repitas.';

function syncRouteFromHash() {
  const parsed = parseHash(location.hash);
  const nextRoute = normalizeRoute(parsed, state);
  if (shouldClearEventoFormDraftOnLeave(state.route?.section, nextRoute.section)) {
    state.eventoFormDraft = null;
  }
  state.route = nextRoute;
  if (parsed.sheet === 'reportar' || parsed.section === 'cuenta') {
    sheetReturnHash = state.routeBeforeSheet || '#/inicio';
  }
  const tab = parsed.section === 'informacion' ? (parsed.sub || 'avisos') : state.infoTab;
  if (['avisos', 'requisitos', 'proveedores'].includes(tab)) state.infoTab = tab;
  if (parsed.query.get('ver') === 'anteriores') state.calView = 'anteriores';
}

let toastTimer = null;

function showToast(message) {
  state.toastMessage = message;
  paint();
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    state.toastMessage = '';
    toastTimer = null;
    paint();
  }, 3200);
}

function askConfirm({ title, message }) {
  return new Promise((resolve) => {
    state.confirm = { title, message, resolve };
    paint();
  });
}

function paint() {
  state.drafts = captureDecideDrafts(root, state.drafts || {});
  let html = renderPortal(state);
  const bodyWrap = html.match(/^<body([^>]*)>([\s\S]*)<\/body>\s*$/);
  if (bodyWrap) {
    syncPortalBodyFromOpenTag(document.body, bodyWrap[1]);
    html = bodyWrap[2];
  }
  root.innerHTML = html;
  syncCodeCells();
  bindDatePickers(root);
  bindCalendarioRetry(root);
  focusRouteHeading();
  focusRevisionDecisionError();
}

function bindCalendarioRetry(host) {
  const btn = host.querySelector('#retry-eventos-load');
  if (!btn) return;
  btn.addEventListener('click', () => {
    void retryEventosLoad();
  });
}

async function retryEventosLoad() {
  if (state.eventosRetrying) return;
  await reloadEventosCalendar(state, () => api.loadEventos());
  paint();
}

function focusRevisionDecisionError() {
  if (!state.adminError || state.route?.section !== 'revision') return;
  requestAnimationFrame(() => {
    const box = root.querySelector('.decide-form .decide-inline-error');
    const motivo = root.querySelector('.decide-form textarea[name="motivo"]');
    if (box) box.scrollIntoView({ block: 'center', behavior: 'instant' });
    if (
      motivo
      && (state.adminError.includes('motivo') || state.adminError.includes('Motivo'))
    ) {
      motivo.focus({ preventScroll: true });
    }
  });
}

function focusRouteHeading() {
  if (state.screen !== 'app' || !state.route) return;
  const h1 = root.querySelector('.title[tabindex="-1"], .hn[tabindex="-1"]');
  h1?.focus({ preventScroll: true });
}

function syncCodeCells() {
  const input = document.getElementById('code');
  const wrap = root.querySelector('.code-cells');
  if (!input || !wrap) return;
  const applyNormalized = () => {
    const v = normalizeLoginCodeInput(input.value);
    if (input.value !== v) input.value = v;
    return v;
  };
  const render = () => {
    const v = applyNormalized();
    const cells = [];
    for (let i = 0; i < 6; i += 1) {
      const ch = v[i];
      const cls = !ch && i === v.length ? ' cur' : ch ? ' f' : '';
      cells.push(`<span class="${cls.trim()}">${ch || ''}</span>`);
    }
    wrap.innerHTML = cells.join('');
    const submit = document.querySelector('#code-form button[type="submit"]');
    if (submit) submit.disabled = state.busy || v.length < 6;
  };
  input.addEventListener('input', render);
  input.addEventListener('paste', (e) => {
    e.preventDefault();
    const clip = e.clipboardData?.getData('text') ?? '';
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    input.value = normalizeLoginCodeInput(
      input.value.slice(0, start) + clip + input.value.slice(end),
    );
    render();
  });
  const field = wrap.closest('.code-field');
  field?.addEventListener('click', () => input.focus());
  if (state.screen === 'code') input.focus();
  render();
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

function readRestaurantCount() {
  const n = globalThis.__CANACO_RESTAURANT_COUNT;
  return typeof n === 'number' && n > 0 ? n : null;
}

async function loadRestaurantCount() {
  try {
    let count = readRestaurantCount();
    if (count == null) {
      const existing = document.querySelector('script[src*="restaurants-data"]');
      if (!existing || readRestaurantCount() == null) {
        await new Promise((resolve, reject) => {
          if (existing) {
            existing.addEventListener('load', () => resolve(), { once: true });
            existing.addEventListener('error', () => reject(new Error('load')), { once: true });
            return;
          }
          const s = document.createElement('script');
          s.src = '/assets/restaurants-data.js';
          s.onload = () => resolve();
          s.onerror = () => reject(new Error('load'));
          document.head.appendChild(s);
        });
      }
      count = readRestaurantCount();
    }
    state.restaurantCount = count;
  } catch {
    state.restaurantCount = null;
  }
  if (state.screen === 'login' || state.screen === 'code' || state.screen === 'loading') paint();
}

async function loadExtras() {
  const [ev, info, perfil] = await Promise.all([
    api.loadEventos(),
    api.loadInformacion(),
    api.loadPerfil(),
  ]);
  applyEventosLoad(state, ev);
  if (info.ok) state.informacion = info.informacion;
  if (perfil.ok) {
    state.perfil = perfil.perfil;
    state.phoneGate = !hasStoredPhone(perfil.perfil);
    state.phoneGateError = '';
  }
  const socioId = state.socios?.[0]?.id;
  if (socioId) {
    const usuarios = await api.listarUsuariosSocio(socioId);
    if (usuarios.ok) state.usuariosRestaurante = usuarios.usuarios;
  }
  if (canManageUsuarios(state.roles || [])) {
    const list = await api.listarRestaurantesUsuarios();
    if (list.ok) state.restaurantesUsuarios = list.restaurantes;
  }
}

function applyHome(data) {
  home = data;
  syncRouteFromHash();
  if (!state.selId && data.pendientes?.length) state.selId = data.pendientes[0].id;
  const now = hoy();
  const [y, m] = now.split('-').map(Number);
  if (!state.calMonth) state.calMonth = { year: y, month: m };
  Object.assign(state, {
    screen: 'app',
    busy: false,
    error: '',
    userEmail: data.email,
    userId: data.userId || '',
    roles: data.roles,
    socios: data.socios,
    membresias: data.membresias,
    renovaciones: data.renovaciones,
    cuotas: data.cuotas,
    staff: data.staff,
    puedeAprobar: data.puedeAprobar,
    pendientes: data.pendientes,
    hoy: now,
    fecha: state.fecha || now,
    anio: state.anio || anioSugerido(now),
    pagoError: state.pagoError || '',
    pagoNote: state.pagoNote || '',
    adminError: '',
    adminNote: '',
    esperadoTexto: 'Elige la fecha',
    esperadoMonto: null,
  });
  state.route = normalizeRoute(parseHash(location.hash), state);
  state.inicioExtrasReady = false;
  paint();
  refreshPreview();
  loadExtras().then(() => {
    if (state.screen === 'app') {
      state.inicioExtrasReady = true;
      paint();
    }
  });
}

async function reloadHome() {
  const loaded = await api.loadHome();
  if (!loaded.ok) {
    if (loaded.signedOut) {
      state.screen = 'login';
      state.error = '';
      state.route = null;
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

function closeSheet() {
  const back = sheetReturnHash || state.routeBeforeSheet || '#/cuotas';
  if (window.history.length > 1) {
    try {
      history.back();
      return;
    } catch {
      /* fall through */
    }
  }
  location.hash = back;
}

function formValue(name) {
  const form = document.getElementById('pago-form');
  if (!form) return '';
  const radio = form.querySelector(`input[name="${name}"]:checked`);
  if (radio) return radio.value;
  const el = form.querySelector(`[name="${name}"], #${name}`);
  return el?.value ?? '';
}

async function boot() {
  state.screen = 'loading';
  state.busy = true;
  state.error = '';
  const deep = parseCodeDeepLink(new URLSearchParams(window.location.search));
  if (deep.strip) stripCodeDeepLinkFromHistory();
  await loadRestaurantCount();
  paint();
  try {
    const { data } = await client.auth.getSession();
    if (!data?.session) {
      if (deep.invalidEmail) {
        state.screen = 'login';
        state.error = 'Ese enlace no trae un correo válido. Escríbelo aquí.';
        return;
      }
      if (applyInviteCodeDeepLink(deep)) return;
      state.screen = 'login';
      return;
    }
    await reloadHome();
  } catch {
    showLoadError('No pudimos abrir tu sesión. Intenta de nuevo.');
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
  const fecha = formValue('fecha') || document.getElementById('fecha')?.value;
  const anio = formValue('anio') || document.getElementById('anio')?.value;
  const socioId = formValue('socio') || document.getElementById('socio')?.value;
  const slot = document.getElementById('esperado');
  if (!fecha || !anio || !socioId || !slot) return;
  state.esperadoMonto = null;
  state.esperadoTexto = 'Consultando la cuota…';
  slot.textContent = state.esperadoTexto;
  const local = localMonto(socioId, fecha, anio);
  const preview = await api.previewMonto(socioId, fecha, anio);
  if (!document.getElementById('esperado')) return;
  if (preview.ok) {
    state.esperadoMonto = preview.monto;
    state.esperadoTexto = '';
    slot.textContent = textoEsperado({ monto: preview.monto, local });
  } else {
    state.esperadoMonto = null;
    state.esperadoTexto = preview.message;
    slot.textContent = preview.message;
  }
}

function syncAnioOptions() {
  const fecha = document.getElementById('fecha')?.value;
  const select = document.getElementById('anio');
  if (!fecha || !select || select.tagName !== 'SELECT') return;
  const current = Number(select.value);
  const opts = aniosPermitidos(fecha);
  const next = opts.includes(current) ? current : anioSugerido(fecha);
  select.innerHTML = opts.map((n) => `<option value="${n}">${n}</option>`).join('');
  select.value = String(next);
}

window.addEventListener('hashchange', () => {
  if (state.screen !== 'app') return;
  const prev = state.route;
  syncRouteFromHash();
  if (!prev?.sheet && state.route?.sheet) {
    state.routeBeforeSheet = hashFor({ section: prev?.section || 'inicio', sub: '', sheet: null, query: new URLSearchParams() });
  }
  paint();
  if (state.route?.sheet === 'reportar') refreshPreview();
});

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
      if (!location.hash) location.hash = '#/inicio';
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
    const fecha = data.get('fecha') || formValue('fecha');
    const anio = data.get('anio') || formValue('anio');
    const metodo = data.get('metodo') || formValue('metodo');
    const socioId = data.get('socio') || formValue('socio');
    state.fecha = fecha;
    state.anio = anio;
    state.monto = data.get('monto');
    state.metodo = metodo;
    state.socioId = socioId;
    const file = form.querySelector('#comprobante')?.files?.[0];
    paint();
    try {
      const result = await api.reportarPago({
        socioId,
        fecha,
        anio,
        monto: data.get('monto'),
        metodo,
        file,
        hoy: hoy(),
      });
      if (!result.ok) {
        state.pagoError = result.message;
        return;
      }
      const opened = await reloadHome();
      if (opened) {
        state.pagoNote = 'Recibimos tu aviso. Queda pendiente hasta que la Sección lo revise.';
        location.hash = '#/cuotas';
        state.route = normalizeRoute(parseHash(location.hash), state);
      }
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
  if (form.id === 'phone-form' || form.id === 'phone-required-form') {
    const isGate = form.id === 'phone-required-form';
    if (isGate) state.phoneGateError = '';
    else state.cuentaError = '';
    const raw = new FormData(form).get('telefono');
    const checked = validateMexicanMobile(raw);
    if (!checked.ok) {
      if (isGate) state.phoneGateError = checked.error;
      else state.cuentaError = checked.error;
      paint();
      return;
    }
    state.busy = true;
    paint();
    const result = await api.savePerfil({ telefono: checked.e164 });
    state.busy = false;
    if (!result.ok) {
      if (isGate) state.phoneGateError = result.message;
      else state.cuentaError = result.message;
      paint();
      return;
    }
    state.perfil = { ...state.perfil, telefono: checked.e164 };
    if (isGate) {
      state.phoneGate = false;
      state.phoneGateError = '';
    } else {
      state.phoneOpen = false;
      showToast('Teléfono actualizado.');
    }
    paint();
    return;
  }
  if (form.id === 'evento-form') {
    const data = new FormData(form);
    state.eventoFormDraft = eventoDraftFromFormData(data, form.dataset.id || state.eventoFormDraft?.id || '');
    state.busy = true;
    state.eventoFormError = '';
    paint();
    const inicio = combineEventoIso(data.get('fecha'), data.get('hora'));
    const finFecha = data.get('fin_fecha');
    const finHora = data.get('fin_hora');
    const fin = finFecha && finHora ? combineEventoIso(finFecha, finHora) : null;
    const draft = state.eventoFormDraft;
    const result = await api.saveEvento({
      id: draft.id || '',
      titulo: data.get('titulo'),
      descripcion: data.get('descripcion'),
      inicio,
      fin,
      lugar: data.get('lugar'),
      minutaUrl: data.get('minuta_url'),
    });
    state.busy = false;
    if (!result.ok) {
      state.eventoFormError = result.message;
      paint();
      return;
    }
    applyEventosLoad(state, await api.loadEventos());
    state.eventoFormDraft = null;
    paint();
    return;
  }
  if (form.classList.contains('invite-user-form')) {
    state.cuentaError = 'Usa el botón Invitar en el roster del restaurante.';
    paint();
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
        const pending = state.pendientes.find((p) => p.id === form.dataset.id);
        const preview = await api.previewMonto(pending?.socioId, fechaNueva, pending?.anio);
        if (preview.ok) esperadoNuevo = preview.monto;
      }
      const override = overrideRaw ? parseMonto(overrideRaw) : null;
      if (override && !override.ok) {
        state.adminError = override.error;
        paint();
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
        paint();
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
        paint();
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

root.addEventListener('change', async (event) => {
  const select = event.target.closest('.portal-role-select');
  if (!select || !select.dataset.changePortalRole) return;
  const userId = select.dataset.changePortalRole;
  const prev = select.dataset.tierCurrent || 'socio';
  const tier = select.value;
  if (tier === prev) return;
  const label = tier === 'mesa_directiva' ? 'Mesa directiva' : 'Socio';
  const ok = await askConfirm({
    title: 'Cambiar rol',
    message: `¿Cambiar el rol en el portal a «${label}»?`,
  });
  if (!ok) {
    select.value = prev;
    return;
  }
  state.cuentaError = '';
  state.busy = true;
  paint();
  const result = await api.portalUsuarioAction({
    action: 'change_role',
    user_id: userId,
    tier,
  });
  state.busy = false;
  if (!result.ok) {
    select.value = prev;
    state.cuentaError = result.message;
    paint();
    return;
  }
  select.dataset.tierCurrent = tier;
  await loadExtras();
  showToast(`Rol actualizado a ${label}.`);
});

root.addEventListener('click', async (event) => {
  const btn = event.target.closest('button, a');
  if (!btn) return;
  if (btn.dataset.sheetClose != null) {
    event.preventDefault();
    if (state.phoneGate) return;
    closeSheet();
    return;
  }
  if (btn.dataset.copyPhone) {
    const text = btn.dataset.copyPhone;
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = 'Copiado';
      setTimeout(() => { if (btn.isConnected) btn.textContent = 'Copiar'; }, 1500);
    } catch {
      state.cuentaError = 'No pudimos copiar el número.';
      paint();
    }
    return;
  }
  if (btn.id === 'retry-home') {
    boot();
    return;
  }
  if (btn.dataset.comprobantePath) {
    btn.disabled = true;
    try {
      const result = await api.comprobanteFirmado(btn.dataset.comprobantePath);
      if (!result.ok) {
        showToast(result.message);
        return;
      }
      window.open(result.url, '_blank', 'noopener');
    } catch {
      showToast('No pudimos preparar la descarga. Intenta de nuevo.');
    } finally {
      if (btn.isConnected) btn.disabled = false;
    }
    return;
  }
  if (btn.dataset.queueId) {
    state.selId = btn.dataset.queueId;
    paint();
    return;
  }
  if (btn.dataset.calPrev != null) {
    const { year, month } = state.calMonth;
    const m = month === 1 ? 12 : month - 1;
    const y = month === 1 ? year - 1 : year;
    state.calMonth = { year: y, month: m };
    paint();
    return;
  }
  if (btn.dataset.calNext != null) {
    const { year, month } = state.calMonth;
    const m = month === 12 ? 1 : month + 1;
    const y = month === 12 ? year + 1 : year;
    state.calMonth = { year: y, month: m };
    paint();
    return;
  }
  if (btn.dataset.calView) {
    state.calView = btn.dataset.calView;
    paint();
    return;
  }
  if (btn.dataset.infoTab) {
    state.infoTab = btn.dataset.infoTab;
    location.hash = btn.dataset.infoTab === 'avisos' ? '#/informacion' : `#/informacion/${btn.dataset.infoTab}`;
    paint();
    return;
  }
  if (btn.dataset.togglePassword != null || btn.dataset.confirmCancel != null) {
    if (btn.dataset.confirmCancel != null && state.confirm) {
      state.confirm.resolve(false);
      state.confirm = null;
      paint();
      return;
    }
    if (btn.dataset.togglePassword != null) {
      state.passwordOpen = !state.passwordOpen;
      paint();
      return;
    }
  }
  if (btn.dataset.confirmOk != null && state.confirm) {
    state.confirm.resolve(true);
    state.confirm = null;
    paint();
    return;
  }
  if (btn.dataset.togglePhone != null) {
    state.phoneOpen = !state.phoneOpen;
    paint();
    return;
  }
  if (btn.dataset.deleteEvento) {
    const okDel = await askConfirm({ title: 'Eliminar evento', message: '¿Eliminar este evento?' });
    if (!okDel) return;
    state.busy = true;
    paint();
    const result = await api.deleteEvento(btn.dataset.deleteEvento);
    state.busy = false;
    if (!result.ok) {
      state.eventoFormError = result.message;
      paint();
      return;
    }
    applyEventosLoad(state, await api.loadEventos());
    state.eventoFormDraft = eventoFormDraftAfterDelete(state.eventoFormDraft, btn.dataset.deleteEvento);
    paint();
    return;
  }
  if (btn.dataset.cancelEventoEdit != null || btn.dataset.newEvento != null) {
    state.eventoFormDraft = null;
    state.eventoFormError = '';
    paint();
    return;
  }
  if (btn.dataset.editEvento) {
    const ev = state.eventos.find((e) => e.id === btn.dataset.editEvento);
    if (ev) {
      state.eventoFormDraft = eventoDraftFromEvento(ev);
      state.eventoFormError = '';
      paint();
    }
    return;
  }
  if (btn.dataset.inviteContacto) {
    state.cuentaError = '';
    const okInv = await askConfirm({
      title: 'Enviar invitación',
      message: '¿Enviar invitación a este contacto del roster?',
    });
    if (!okInv) return;
    state.busy = true;
    paint();
    const result = await api.portalUsuarioAction({
      action: 'invite',
      contacto_id: btn.dataset.inviteContacto,
    });
    state.busy = false;
    if (!result.ok) {
      state.cuentaError = result.message;
      paint();
      return;
    }
    await loadExtras();
    showToast('Invitación enviada.');
    return;
  }
  if (btn.dataset.removeUsuario) {
  const [socioId, userId] = btn.dataset.removeUsuario.split('|');
    const okRem = await askConfirm({
      title: 'Quitar usuario',
      message: '¿Quitar este usuario del restaurante?',
    });
    if (!okRem) return;
    const result = await api.portalUsuarioAction({ action: 'remove', socio_id: socioId, user_id: userId });
    if (!result.ok) {
      state.cuentaError = result.message;
      paint();
      return;
    }
    await loadExtras();
    showToast('Usuario desvinculado.');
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
      route: null,
    });
    paint();
  }
});

root.addEventListener('change', (event) => {
  if (event.target?.id === 'fecha') syncAnioOptions();
  if (['fecha', 'anio', 'socio'].includes(event.target?.name) || ['fecha', 'anio', 'socio'].includes(event.target?.id)) {
    refreshPreview();
  }
  if (event.target?.id === 'comprobante') {
    const label = event.target.closest('label.drop');
    const nameEl = label?.querySelector('.comprobante-filename');
    const file = event.target.files?.[0];
    if (!label || !nameEl) return;
    if (!file) {
      label.classList.remove('has-file');
      nameEl.textContent = 'Elige un archivo';
      nameEl.removeAttribute('title');
      return;
    }
    label.classList.add('has-file');
    nameEl.textContent = file.name;
    nameEl.setAttribute('title', file.name);
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && state.route?.sheet && !state.phoneGate) {
    event.preventDefault();
    closeSheet();
  }
});

boot();